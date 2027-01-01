// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  navigate: vi.fn(),
  listModules: vi.fn(),
  getEnrolledCourses: vi.fn(),
  listAssignments: vi.fn(),
  listSubmissions: vi.fn(),
  createSubmission: vi.fn(),
  getStudentCertificates: vi.fn(),
  claimCertificate: vi.fn(),
  listDocuments: vi.fn(),
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => mocks.useAuth(),
}));
vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
vi.mock('../../services/database', () => ({
  learningService: { listModules: mocks.listModules },
  databaseService: { listDocuments: mocks.listDocuments },
  COLLECTIONS: { COURSE_MATERIALS: 'course_materials' },
  Query: { equal: (...args: unknown[]) => args },
  assignmentsService: { listAssignments: mocks.listAssignments },
  submissionsService: {
    listStudentSubmissions: mocks.listSubmissions,
    createSubmission: mocks.createSubmission,
  },
  certificatesService: {
    getStudentCertificates: mocks.getStudentCertificates,
    claimCertificate: mocks.claimCertificate,
  },
}));
vi.mock('../../services/database/profiles', () => ({
  profilesService: { getEnrolledCourses: mocks.getEnrolledCourses },
}));
vi.mock('../../services/storage', () => ({
  storageService: { getFileView: () => 'https://example.test/file' },
  BUCKETS: { COURSE_MATERIALS: 'course_materials' },
}));
vi.mock('../../services/ai/chat', () => ({ generateChatReply: vi.fn() }));
vi.mock('../../services/ai/pdfExtract', () => ({ extractPdfText: vi.fn() }));

import { StudentDashboard } from './StudentDashboard';

const course1 = {
  $id: 'course-1',
  title: 'Course 1',
  description: 'First course',
  programId: 'program-1',
};
const course2 = {
  $id: 'course-2',
  title: 'Course 2',
  description: 'Second course',
  programId: 'program-1',
};
const assignment1 = {
  $id: 'assignment-1',
  title: 'Assignment 1',
  description: 'First assignment',
  courseId: 'course-1',
  instructorId: 'instructor-1',
  institutionId: 'inst-A',
  dueDate: '2027-02-01',
};
const assignmentOther = {
  $id: 'assignment-other',
  title: 'Assignment Other',
  description: 'Hidden assignment',
  courseId: 'course-9',
  instructorId: 'instructor-1',
  institutionId: 'inst-A',
  dueDate: '2027-02-01',
};
const createdSubmission = {
  $id: 'submission-1',
  assignmentId: 'assignment-1',
  institutionId: 'inst-A',
  studentId: 'student-1',
  studentName: 'Student One',
  content: 'My answer',
  status: 'pending',
  grade: '',
  feedback: '',
  submittedAt: '2026-12-30T10:00:00.000Z',
};
const certificate1 = {
  $id: 'cert-1',
  studentId: 'student-1',
  studentName: 'Student One',
  courseId: 'course-1',
  courseName: 'Course 1',
  issueDate: '2026-12-30T10:00:00.000Z',
  certificateUrl: '',
};
const certificate2 = {
  $id: 'cert-2',
  studentId: 'student-1',
  studentName: 'Student One',
  courseId: 'course-2',
  courseName: 'Course 2',
  issueDate: '2026-12-30T10:05:00.000Z',
  certificateUrl: '',
};

const authValue = {
  user: { $id: 'student-1', name: 'Student One', email: 's1@example.test' },
  profile: {
    $id: 'profile-1',
    userId: 'student-1',
    fullName: 'Student One',
    email: 's1@example.test',
    role: 'student',
    institutionId: 'inst-A',
    departmentId: 'dept-A',
  },
  loading: false,
  isAuthenticated: true,
  signOut: vi.fn(),
  refreshUser: vi.fn(),
};

describe('StudentDashboard LMS authorization integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue(authValue);
    mocks.listModules.mockResolvedValue([course1, course2]);
    mocks.getEnrolledCourses.mockResolvedValue(['course-1', 'course-2']);
    mocks.listAssignments.mockResolvedValue([assignment1]);
    mocks.listSubmissions.mockResolvedValue([]);
    mocks.getStudentCertificates.mockResolvedValue([]);
    mocks.listDocuments.mockResolvedValue([]);
    mocks.createSubmission.mockResolvedValue(createdSubmission);
    mocks.claimCertificate.mockResolvedValue(certificate2);
  });

  afterEach(() => {
    cleanup();
  });

  it('loads LMS data through authorized services and filters assignments to enrolled courses', async () => {
    mocks.listAssignments.mockResolvedValue([assignment1, assignmentOther]);

    render(<StudentDashboard />);

    expect(await screen.findByText('Course 1')).toBeTruthy();
    expect(mocks.listAssignments).toHaveBeenCalledTimes(1);
    expect(mocks.listSubmissions).toHaveBeenCalledTimes(1);
    expect(mocks.getStudentCertificates).toHaveBeenCalledTimes(1);
    expect(
      mocks.listDocuments.mock.calls.every(([collection]) => collection === 'course_materials')
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Assignments' }));
    expect(await screen.findByText('Assignment 1')).toBeTruthy();
    expect(screen.queryByText('Assignment Other')).toBeNull();
  });

  it('submits work as the verified student and blocks accidental duplicate submissions', async () => {
    let resolveSubmission!: (value: typeof createdSubmission) => void;
    mocks.createSubmission.mockReturnValue(
      new Promise((resolve) => {
        resolveSubmission = resolve;
      })
    );
    mocks.listSubmissions.mockResolvedValueOnce([]).mockResolvedValue([createdSubmission]);

    render(<StudentDashboard />);
    expect(await screen.findByText('Course 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Assignments' }));
    expect(await screen.findByText('Assignment 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Submit Work' }));

    const textarea = await screen.findByPlaceholderText('Enter your submission text...');
    fireEvent.change(textarea, { target: { value: '  My answer  ' } });
    const form = textarea.closest('form');
    expect(form).not.toBeNull();
    fireEvent.submit(form!);
    fireEvent.submit(form!);

    expect(mocks.createSubmission).toHaveBeenCalledTimes(1);
    expect(mocks.createSubmission).toHaveBeenCalledWith({
      assignmentId: 'assignment-1',
      content: 'My answer',
    });

    resolveSubmission(createdSubmission);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Submit Work' })).toBeNull();
    });
  });

  it('claims a certificate through the server and ignores duplicate clicks while in flight', async () => {
    let resolveClaim!: (value: typeof certificate2) => void;
    mocks.claimCertificate.mockReturnValue(
      new Promise((resolve) => {
        resolveClaim = resolve;
      })
    );
    mocks.getStudentCertificates
      .mockResolvedValueOnce([])
      .mockResolvedValue([certificate1, certificate2]);

    render(<StudentDashboard />);
    expect(await screen.findByText('Course 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Certificates' }));
    const claimButtons = await screen.findAllByRole('button', { name: 'Claim Certificate' });
    expect(claimButtons).toHaveLength(2);
    fireEvent.click(claimButtons[1]);
    fireEvent.click(claimButtons[1]);

    expect(mocks.claimCertificate).toHaveBeenCalledTimes(1);
    expect(mocks.claimCertificate).toHaveBeenCalledWith('course-2');
    expect(
      (screen.getByRole('button', { name: 'Claiming...' }) as HTMLButtonElement).disabled
    ).toBe(true);

    resolveClaim(certificate2);
    await waitFor(() => expect(mocks.getStudentCertificates).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getAllByText('Claimed')).toHaveLength(2));
  });

  it('shows server authorization errors without falling back to direct Appwrite reads', async () => {
    mocks.listAssignments.mockRejectedValue(
      new Error('Your account is not linked to an institution.')
    );

    render(<StudentDashboard />);

    expect(
      await screen.findByText('Your account is not linked to an institution.')
    ).toBeTruthy();
    expect(mocks.listDocuments).not.toHaveBeenCalled();
  });
});
