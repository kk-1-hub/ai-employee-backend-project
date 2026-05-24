import { AppError } from '../../shared/errors';
import { storageClient } from '../../shared/storage';
import { consumeUploadToken } from '../../shared/storage/local';
import type { PresignUploadBody } from './dto';

export async function createUploadPresign(accountId: string, input: PresignUploadBody) {
  const storage = storageClient();
  return storage.createPresignedUpload({
    accountId,
    scope: input.scope,
    fileName: input.fileName,
    contentType: input.contentType,
  });
}

export async function uploadLocalObject(token: string, body: Buffer) {
  const payload = await consumeUploadToken(token);
  if (!payload) throw new AppError('UPLOAD_TOKEN_INVALID', 404, 'Upload token is invalid or expired');
  if (!body.length) throw new AppError('UPLOAD_EMPTY', 400, 'Upload body is empty');
  return storageClient().putObject({
    objectKey: payload.objectKey,
    contentType: payload.contentType,
    body,
  });
}
