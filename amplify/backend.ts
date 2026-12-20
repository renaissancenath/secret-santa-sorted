import { defineBackend } from '@aws-amplify/backend';
import { Stack, RemovalPolicy, CfnOutput } from 'aws-cdk-lib';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { CfnPolicy, CfnPolicyStore } from 'aws-cdk-lib/aws-verifiedpermissions';
import {
  AuthorizationType,
  CognitoUserPoolsAuthorizer,
  Cors,
  LambdaIntegration,
  ResponseType,
  RestApi,
} from 'aws-cdk-lib/aws-apigateway';
import { auth } from './auth/resource';
import { santaApi } from './functions/santa-api/resource';
import { storage } from './storage/resource';
import { CEDAR_POLICIES } from './functions/santa-api/policies';

/**
 * Secret Santa, Sorted on AWS:
 *   Amplify Hosting  -> React app
 *   Amazon Cognito   -> sign-in (Amplify Auth)
 *   API Gateway      -> REST API, every route behind a Cognito authorizer
 *   AWS Lambda       -> draw engine + privacy rules (santa-api)
 *   Amazon Bedrock   -> "Jingle" helper elf (Amazon Nova via the Converse API)
 *   Amazon DynamoDB  -> groups, members, wishlists, exclusions, assignments, profiles, leaderboard (one table)
 *   Amazon S3        -> photos of sent gifts (Amplify Storage)
 *   Verified Permissions -> Cedar policies for who may read a wishlist or see the matches
 */
const backend = defineBackend({ auth, santaApi, storage });

// --- DynamoDB: one on-demand table, created in the Lambda's stack to avoid cross-stack cycles
const fnStack = Stack.of(backend.santaApi.resources.lambda);
const table = new Table(fnStack, 'SantaTable', {
  partitionKey: { name: 'PK', type: AttributeType.STRING },
  sortKey: { name: 'SK', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: false },
  removalPolicy: RemovalPolicy.DESTROY,
});
table.grantReadWriteData(backend.santaApi.resources.lambda);
backend.santaApi.addEnvironment('SANTA_TABLE_NAME', table.tableName);
new CfnOutput(fnStack, 'SantaTableName', { value: table.tableName });

// --- Amazon Verified Permissions: Cedar policies decide who may read a letter to Santa
const policyStore = new CfnPolicyStore(fnStack, 'SantaPolicyStore', {
  validationSettings: { mode: 'OFF' },
  description: 'Secret Santa, Sorted: who may read a wishlist or see the matches',
});
CEDAR_POLICIES.forEach((p) => {
  new CfnPolicy(fnStack, `Policy${p.id}`, {
    policyStoreId: policyStore.attrPolicyStoreId,
    definition: { static: { statement: p.statement, description: p.description } },
  });
});
backend.santaApi.resources.lambda.addToRolePolicy(
  new PolicyStatement({ actions: ['verifiedpermissions:IsAuthorized'], resources: [policyStore.attrArn] }),
);
backend.santaApi.addEnvironment('SANTA_POLICY_STORE_ID', policyStore.attrPolicyStoreId);
new CfnOutput(fnStack, 'SantaPolicyStoreId', { value: policyStore.attrPolicyStoreId });

// --- Amazon Bedrock: the "Jingle" helper calls Amazon Nova through cross-region inference profiles
backend.santaApi.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
    resources: [
      'arn:aws:bedrock:*::foundation-model/amazon.nova-*',
      'arn:aws:bedrock:*:*:inference-profile/*amazon.nova-*',
    ],
  }),
);

// --- API Gateway: REST API, Cognito-protected, proxying everything to the Lambda
const apiStack = backend.createStack('santa-api-stack');
const api = new RestApi(apiStack, 'SantaRestApi', {
  restApiName: 'secret-santa-sorted',
  deploy: true,
  deployOptions: {
    stageName: 'dev',
    throttlingRateLimit: 50,
    throttlingBurstLimit: 100,
    // The public help route gets a much tighter limit.
    methodOptions: { '/help/POST': { throttlingRateLimit: 3, throttlingBurstLimit: 10 } },
  },
  defaultCorsPreflightOptions: {
    allowOrigins: Cors.ALL_ORIGINS,
    allowMethods: Cors.ALL_METHODS,
    allowHeaders: Cors.DEFAULT_HEADERS,
  },
});
const authorizer = new CognitoUserPoolsAuthorizer(apiStack, 'SantaCognitoAuth', {
  cognitoUserPools: [backend.auth.resources.userPool],
});
const integration = new LambdaIntegration(backend.santaApi.resources.lambda);
api.root.addProxy({
  anyMethod: true,
  defaultIntegration: integration,
  defaultMethodOptions: { authorizationType: AuthorizationType.COGNITO, authorizer },
});
// Public route for the helper elf (no sign-in needed, throttled above)
api.root.addResource('help').addMethod('POST', integration, { authorizationType: AuthorizationType.NONE });

// So the browser can read 401/403 errors from the authorizer
for (const type of [ResponseType.DEFAULT_4XX, ResponseType.DEFAULT_5XX]) {
  api.addGatewayResponse(`Cors${type.responseType}`, {
    type,
    responseHeaders: {
      'Access-Control-Allow-Origin': "'*'",
      'Access-Control-Allow-Headers': "'*'",
    },
  });
}

// Written into amplify_outputs.json so the React app can find the API
backend.addOutput({
  custom: {
    API: {
      [api.restApiName]: {
        endpoint: api.url,
        region: Stack.of(api).region,
        apiName: api.restApiName,
      },
    },
  },
});
