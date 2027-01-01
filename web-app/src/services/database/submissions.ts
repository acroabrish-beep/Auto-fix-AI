import { Submission } from '../../types';
import { runEducationAction } from '../education/educationActions';

export type SubmissionRecord = Submission;

export interface CreateSubmissionInput {
  assignmentId: string;
  content: string;
}

export const submissionsService = {
  // List only the signed-in student's own submissions.
  async listStudentSubmissions(_studentId?: string) {
    const result = await runEducationAction<Submission[]>('list_submissions', {});
    return Array.isArray(result) ? result : [];
  },

  // Instructor/authorized staff list submissions for an assignment they may read.
  async listAssignmentSubmissions(assignmentId: string, _instructorId?: string) {
    const result = await runEducationAction<Submission[]>('list_submissions', { assignmentId });
    return Array.isArray(result) ? result : [];
  },

  // List all submissions the signed-in instructor/admin is authorized to review.
  async listSubmissions() {
    const result = await runEducationAction<Submission[]>('list_submissions', {});
    return Array.isArray(result) ? result : [];
  },

  async getSubmission(submissionId: string) {
    return await runEducationAction<Submission>('get_submission', { submissionId });
  },

  // Create a submission as the verified student. Ownership, institution,
  // status and timestamps are all derived on the server.
  async createSubmission(input: CreateSubmissionInput) {
    if (!input.assignmentId || !input.content.trim()) {
      throw new Error('Assignment ID and submission content are required.');
    }
    return await runEducationAction<Submission>('create_submission', {
      assignmentId: input.assignmentId,
      content: input.content,
    });
  },

  async updateSubmission(submissionId: string, content: string) {
    if (!submissionId || !content.trim()) {
      throw new Error('Submission ID and content are required.');
    }
    return await runEducationAction<Submission>('update_submission', {
      submissionId,
      content,
    });
  },

  // Grade only submissions attached to the caller's assigned courses.
  async gradeSubmission(
    submissionId: string,
    grade: string,
    feedback: string,
    status: 'graded' | 'returned' = 'graded'
  ) {
    return await runEducationAction<Submission>('grade_submission', {
      submissionId,
      grade,
      feedback,
      status,
    });
  },
};
