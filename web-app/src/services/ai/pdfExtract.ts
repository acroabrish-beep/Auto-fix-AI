import { account, client } from '../../lib/appwrite/client';
import { resolveAppwriteFunctionId } from '../../lib/appwriteConfig';
import { Functions } from 'appwrite';

const functions = new Functions(client);

function getPdfExtractFunctionId(): string {
  return resolveAppwriteFunctionId('pdf_extract').trim();
}

export interface PdfExtractionResult {
  success: boolean;
  text: string;
  length?: number;
  error?: string;
}

export async function extractPdfText(
  materialId: string,
  fileId?: string,
  bucketId?: string
): Promise<string> {
  const pdfExtractFunctionId = getPdfExtractFunctionId();
  if (!pdfExtractFunctionId) {
    throw new Error('PDF extraction function is not configured.');
  }

  // Mint a fresh JWT for server-side verification regardless of whether Appwrite
  // auto-forwards the x-appwrite-user-jwt header for this execution.
  let jwt: string | undefined;
  try {
    jwt = (await account.createJWT()).jwt;
  } catch {
    // Let the function return 401 if Appwrite did not inject caller headers.
  }

  const execution = await functions.createExecution(
    pdfExtractFunctionId,
    JSON.stringify({ materialId, fileId, bucketId, ...(jwt ? { jwt } : {}) })
  );

  const statusCode = execution.responseStatusCode ?? 0;
  if (execution.status === 'failed' || statusCode >= 400) {
    let message = 'PDF extraction failed.';
    try {
      const parsed = JSON.parse(execution.responseBody || '{}');
      if (parsed?.error) message = parsed.error;
    } catch {
      if (execution.responseBody) message = execution.responseBody;
    }
    throw new Error(message);
  }

  if (!execution.responseBody) {
    throw new Error('PDF extraction returned an empty response.');
  }

  const parsed = JSON.parse(execution.responseBody);
  if (!parsed?.success) {
    throw new Error(parsed?.error || 'PDF extraction failed.');
  }

  return parsed.text || '';
}
