import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.APPWRITE_ENDPOINT = 'https://appwrite.test/v1';
process.env.APPWRITE_PROJECT_ID = 'test-project';
process.env.APPWRITE_API_KEY = 'test-appwrite-key';
process.env.APPWRITE_DATABASE_ID = 'autofix-ai-db';
process.env.GEMINI_API_KEY = 'test-gemini-key';

const {
  resolveMaterialDocumentBucket,
  resolveMaterialFileBinding,
} = await import('../index.js');

test('resolveMaterialDocumentBucket supplies the allowlisted bucket for rows without bucketId', () => {
  const resolved = resolveMaterialDocumentBucket({ $id: 'material-1', fileId: 'file-1' });
  assert.equal(resolved.bucketId, 'course-materials');
  assert.deepEqual(resolveMaterialFileBinding(resolved, 'file-1', 'course-materials'), {
    fileId: 'file-1',
    bucketId: 'course-materials',
  });
});

test('resolveMaterialDocumentBucket preserves an explicit bucketId for strict binding checks', () => {
  const material = { $id: 'material-1', fileId: 'file-1', bucketId: 'other-bucket' };
  assert.equal(resolveMaterialDocumentBucket(material), material);
  assert.throws(
    () => resolveMaterialFileBinding(resolveMaterialDocumentBucket(material), 'file-1', undefined),
    /storage bucket is invalid/i
  );
});
