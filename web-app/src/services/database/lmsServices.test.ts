import { beforeEach, describe, expect, it, vi } from 'vitest';

const education = vi.hoisted(() => ({
  run: vi.fn(),
}));

vi.mock('../education/educationActions', () => ({
  runEducationAction: education.run,
}));

import { assignmentsService } from './assignments';
import { submissionsService } from './submissions';
import { certificatesService } from './certificates';

describe('LMS database services route through education-actions', () => {
  beforeEach(() => {
    education.run.mockReset();
    education.run.mockResolvedValue([]);
  });

  it('never sends tenant or ownership fields with assignment requests', async () => {
    await assignmentsService.listAssignments('inst-tamper', 'dept-tamper', 'course-1');
    expect(education.run).toHaveBeenLastCalledWith('list_assignments', { courseId: 'course-1' });

    await assignmentsService.listStudentAssignments('student-other');
    expect(education.run).toHaveBeenLastCalledWith('list_assignments', {});

    await assignmentsService.getAssignment('assignment-1');
    expect(education.run).toHaveBeenLastCalledWith('get_assignment', {
      assignmentId: 'assignment-1',
    });

    await assignmentsService.createAssignment({
      title: 'Brake inspection',
      description: 'Inspect pads and rotors',
      courseId: 'course-1',
      dueDate: '2027-02-01',
      instructorId: 'instructor-other',
      institutionId: 'inst-B',
      role: 'global_admin',
    } as never);
    expect(education.run).toHaveBeenLastCalledWith('create_assignment', {
      title: 'Brake inspection',
      description: 'Inspect pads and rotors',
      courseId: 'course-1',
      dueDate: '2027-02-01',
    });

    await assignmentsService.updateAssignment('assignment-1', {
      title: 'Updated title',
      description: 'Updated description',
      dueDate: '2027-02-02',
      instructorId: 'instructor-other',
      institutionId: 'inst-B',
    });
    expect(education.run).toHaveBeenLastCalledWith('update_assignment', {
      assignmentId: 'assignment-1',
      title: 'Updated title',
      description: 'Updated description',
      dueDate: '2027-02-02',
    });

    await assignmentsService.assignInstructor('instructor-2', 'course-2');
    expect(education.run).toHaveBeenLastCalledWith('assign_instructor_to_course', {
      instructorId: 'instructor-2',
      courseId: 'course-2',
    });
  });

  it('scopes submissions on the server and strips client-supplied identity fields', async () => {
    await submissionsService.listStudentSubmissions('student-other');
    expect(education.run).toHaveBeenLastCalledWith('list_submissions', {});

    await submissionsService.listAssignmentSubmissions('assignment-1', 'instructor-other');
    expect(education.run).toHaveBeenLastCalledWith('list_submissions', {
      assignmentId: 'assignment-1',
    });

    await submissionsService.listSubmissions();
    expect(education.run).toHaveBeenLastCalledWith('list_submissions', {});

    await submissionsService.getSubmission('submission-1');
    expect(education.run).toHaveBeenLastCalledWith('get_submission', {
      submissionId: 'submission-1',
    });

    await submissionsService.createSubmission({
      assignmentId: 'assignment-1',
      content: 'My answer',
      studentId: 'student-other',
      institutionId: 'inst-B',
      departmentId: 'dept-B',
      status: 'graded',
      grade: 'A',
    } as never);
    expect(education.run).toHaveBeenLastCalledWith('create_submission', {
      assignmentId: 'assignment-1',
      content: 'My answer',
    });

    await submissionsService.updateSubmission('submission-1', 'Updated answer');
    expect(education.run).toHaveBeenLastCalledWith('update_submission', {
      submissionId: 'submission-1',
      content: 'Updated answer',
    });

    await submissionsService.gradeSubmission('submission-1', '95', 'Well done');
    expect(education.run).toHaveBeenLastCalledWith('grade_submission', {
      submissionId: 'submission-1',
      grade: '95',
      feedback: 'Well done',
      status: 'graded',
    });
  });

  it('rejects empty submission content before calling the function', async () => {
    await expect(
      submissionsService.createSubmission({ assignmentId: 'assignment-1', content: '   ' })
    ).rejects.toThrow(/required/i);
    expect(education.run).not.toHaveBeenCalled();

    await expect(submissionsService.updateSubmission('submission-1', '')).rejects.toThrow(
      /required/i
    );
    expect(education.run).not.toHaveBeenCalled();
  });

  it('never sends a client-supplied student id when listing or claiming certificates', async () => {
    await certificatesService.getStudentCertificates('student-other');
    expect(education.run).toHaveBeenLastCalledWith('list_certificates', {});

    await certificatesService.getCertificate('certificate-1');
    expect(education.run).toHaveBeenLastCalledWith('get_certificate', {
      certificateId: 'certificate-1',
    });

    await certificatesService.claimCertificate('course-1');
    expect(education.run).toHaveBeenLastCalledWith('claim_certificate', {
      courseId: 'course-1',
    });
  });

  it('fails closed for unsupported direct certificate workflows without invoking the SDK', async () => {
    await expect(
      certificatesService.issueCertificate({
        studentId: 'student-1',
        courseId: 'course-1',
        courseName: 'Course 1',
        awardedBy: 'instructor-1',
      })
    ).rejects.toThrow(/server-side issuance workflow/i);

    await expect(certificatesService.getCertificateByCode('ABC123')).rejects.toThrow(
      /server verification endpoint/i
    );
    expect(education.run).not.toHaveBeenCalled();
  });
});
