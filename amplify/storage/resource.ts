import { defineStorage } from '@aws-amplify/backend';

/** Amazon S3 bucket for "gift sent" photos. Signed-in friends can upload and view them. */
export const storage = defineStorage({
  name: 'santaProofs',
  access: (allow) => ({
    'proofs/*': [allow.authenticated.to(['read', 'write'])],
  }),
});
