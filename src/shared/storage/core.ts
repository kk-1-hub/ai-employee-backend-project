export interface PresignedUpload {
  objectKey: string;
  uploadUrl: string;
  publicUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresIn: number;
}

export interface StorageClient {
  createPresignedUpload(input: {
    accountId: string;
    scope: string;
    fileName: string;
    contentType: string;
  }): Promise<PresignedUpload>;

  putObject(input: {
    objectKey: string;
    contentType: string;
    body: Buffer;
  }): Promise<{ publicUrl: string }>;
}
