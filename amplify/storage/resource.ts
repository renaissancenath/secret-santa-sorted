import { defineStorage } from '@aws-amplify/backend';

/** Amazon S3 bucket for "gift sent" photos and good-deed photos. Signed-in players can upload and view them. */
export const storage = defineStorage({
  name: 'santaProofs',
  access: (allow) => ({
    'proofs/*': [allow.authenticated.to(['read', 'write'])],
    'deeds/*': [allow.authenticated.to(['read', 'write'])],
  }),
});
