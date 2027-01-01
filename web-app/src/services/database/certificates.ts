import { Certificate } from '../../types';
import { runEducationAction } from '../education/educationActions';

export type CertificateRecord = Certificate;

export interface CertificateSummary {
  studentId: string;
  courseId: string;
  courseName: string;
  issueDate: string;
  verified: boolean;
}

export interface IssueCertificateInput {
  studentId: string;
  courseId: string;
  courseName: string;
  awardedBy: string;
}

export const certificatesService = {
  // Staff-side certificate issuance is intentionally unsupported until an
  // approved server issuance workflow exists. Keep it fail-closed rather than
  // falling back to a direct browser write.
  async issueCertificate(_certificateData: IssueCertificateInput) {
    throw new Error(
      'Certificate issuance must use an approved server-side issuance workflow.'
    );
  },

  // List only the signed-in student's own certificates.
  async getStudentCertificates(_studentId?: string) {
    const result = await runEducationAction<Certificate[]>('list_certificates', {});
    return Array.isArray(result) ? result : [];
  },

  async getCertificate(certificateId: string) {
    return await runEducationAction<Certificate>('get_certificate', { certificateId });
  },

  // Claim a verified student's own certificate. Duplicate claims are resolved
  // server-side and identity/date fields are never supplied by the browser.
  async claimCertificate(courseId: string) {
    if (!courseId) {
      throw new Error('Course ID is required to claim a certificate.');
    }
    return await runEducationAction<Certificate>('claim_certificate', { courseId });
  },

  // Public verification-by-code is not an authorized browser read. It needs a
  // dedicated approved server endpoint before it can be enabled.
  async getCertificateByCode(_verificationCode: string): Promise<CertificateRecord[]> {
    throw new Error(
      'Certificate verification by code requires an approved server verification endpoint.'
    );
  },
};
