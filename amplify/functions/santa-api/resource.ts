import { defineFunction } from '@aws-amplify/backend';

export const santaApi = defineFunction({
  name: 'santa-api',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 15,
  memoryMB: 512,
});
