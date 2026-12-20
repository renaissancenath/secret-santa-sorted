import { defineAuth } from '@aws-amplify/backend';

/** Amazon Cognito user pool: friends sign up with their email. */
export const auth = defineAuth({
  loginWith: {
    email: {
      verificationEmailStyle: 'CODE',
      verificationEmailSubject: 'Your Secret Santa, Sorted code',
      verificationEmailBody: (createCode: () => string) =>
        `Ho ho ho! Your verification code for Secret Santa, Sorted is ${createCode()}`,
    },
  },
  userAttributes: {
    preferredUsername: { required: false, mutable: true },
  },
});
