// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  navigate: vi.fn(),
  listDocuments: vi.fn(),
  listAssignments: vi.fn(),
  createAssignment: vi.fn(),
  listSubmissions: vi.fn(),
  gradeSubmission: vi.fn(),
  listCourseMaterials: vi.fn(),
  createCourseMaterial: vi.fn(),
  validateMaterialFile: vi.fn(),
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
  databaseService: { listDocuments: mocks.listDocuments },
  COLLECTIONS: {
    PROFILES: 'profiles',
    LEARNING_PROGRESS: 'learning_progress',
    PROGRAMS: 'programs',
    LEARNING_MODULES: 'learning_modules',
    ASSIGNMENTS: 'assignments',
    SUBMISSIONS: 'submissions',
  },
  Query: { equal: (...args: unknown[]) => args },
  assignmentsService: {
    listAssignments: mocks.listAssignments,
    createAssignment: mocks.createAssignment,
  },
  submissionsService: {
    listSubmissions: mocks.listSubmissions,
    gradeSubmission: mocks.gradeSubmission,
  },
}));
vi.mock('../../services/storage', () => ({
  storageService: {},
  BUCKETS: { COURSE_MATERIALS: 'course_materials' },
}));
vi.mock('../../services/ai/courseMaterials', () => ({
  listCourseMaterials: mocks.listCourseMaterials,
  createCourseMaterial: mocks.createCourseMaterial,
  validateMaterialFile: mocks.validateMaterialFile,
}));

import { InstructorDashboard } from './InstructorDashboard';

const program = {
  $id: 'program-1',
  name: 'Program 1',
  departmentId: 'dept-A',
  institutionId: 'inst-A',
  level: 'beginner',
};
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
const courseUnassigned = {
  $id: 'course-3',
  title: 'Course 3',
  description: 'Unassigned course',
  programId: 'program-1',
};
const courseOtherInstitution = {
  $id: 'course-9',
  title: 'Course 9',
  description: 'Other institution course',
  programId: 'program-9',
};
const assignment1 = {
  $id: 'assignment-1',
  title: 'Existing Assignment',
  description: 'Existing description',
  courseId: 'course-1',
  instructorId: 'instructor-1',
  institutionId: 'inst-A',
  dueDate: '2027-02-01',
};
const assignment2 = {
  $id: 'assignment-2',
  title: 'Second Assignment',
  description: 'Second description',
  courseId: 'course-2',
  instructorId: 'instructor-1',
  institutionId: 'inst-A',
  dueDate: '2027-02-05',
};
const createdAssignment = {
  $id: 'assignment-new',
  title: 'Brake Assignment',
  description: 'Inspect brakes',
  courseId: 'course-1',
  instructorId: 'instructor-1',
  institutionId: 'inst-A',
  dueDate: '2027-02-01',
};
const pendingSubmission = {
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

const authValue = {
  user: { $id: 'instructor-1', name: 'Instructor One', email: 'i1@example.test' },
  profile: {
    $id: 'profile-i1',
    userId: 'instructor-1',
    fullName: 'Instructor One',
    email: 'i1@example.test',
    role: 'instructor',
    institutionId: 'inst-A',
    departmentId: 'dept-A',
  },
  loading: false,
  isAuthenticated: true,
  signOut: vi.fn(),
  refreshUser: vi.fn(),
};

describe('InstructorDashboard LMS authorization integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue(authValue);
    mocks.listDocuments.mockImplementation((collection: string) => {
      if (collection === 'programs') return Promise.resolve([program]);
      if (collection === 'learning_modules') {
        return Promise.resolve([course1, course2, courseUnassigned, courseOtherInstitution]);
      }
      return Promise.resolve([]);
    });
    mocks.listAssignments.mockResolvedValue([assignment1, assignment2]);
    mocks.listSubmissions.mockResolvedValue([]);
    mocks.listCourseMaterials.mockResolvedValue([]);
    mocks.createAssignment.mockResolvedValue(createdAssignment);
    mocks.gradeSubmission.mockResolvedValue(pendingSubmission);
  });

  afterEach(() => {
    cleanup();
  });

  it('shows only assigned courses, creates assignments through the server, and avoids duplicate requests', async () => {
    render(<InstructorDashboard />);
    expect(await screen.findByText('Total Students Assigned')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Assignments' }));
    expect(await screen.findByRole('heading', { name: 'Create Assignment' })).toBeTruthy();

    await waitFor(() => expect(mocks.listAssignments).toHaveBeenCalledTimes(1));
    const titleInput = screen.getByPlaceholderText('Assignment title');
    const createForm = titleInput.closest('form');
    expect(createForm).not.toBeNull();
    const courseSelect = within(createForm!).getByRole('combobox');
    const optionValues = within(courseSelect)
      .getAllByRole('option')
      .map((option) => (option as HTMLOptionElement).value);
    expect(optionValues).toEqual(['', 'course-1', 'course-2']);

    fireEvent.change(titleInput, { target: { value: 'Brake Assignment' } });
    fireEvent.change(courseSelect, { target: { value: 'course-1' } });
    fireEvent.change(within(createForm!).getByPlaceholderText('Assignment description'), {
      target: { value: 'Inspect brakes' },
    });
    const dateInput = createForm!.querySelector('input[type="date"]');
    expect(dateInput).not.toBeNull();
    fireEvent.change(dateInput!, { target: { value: '2027-02-01' } });
    fireEvent.submit(createForm!);

    await waitFor(() =>
      expect(mocks.createAssignment).toHaveBeenCalledWith({
        title: 'Brake Assignment',
        description: 'Inspect brakes',
        courseId: 'course-1',
        dueDate: '2027-02-01',
      })
    );
    expect(await screen.findByText('Assignment created successfully.')).toBeTruthy();
    expect(screen.getByText('Brake Assignment')).toBeTruthy();
    expect(mocks.listAssignments).toHaveBeenCalledTimes(1);
    expect(
      mocks.listDocuments.mock.calls.some(
        ([collection]) => collection === 'assignments' || collection === 'submissions'
      )
    ).toBe(false);
  });

  it('grades submissions through the server and blocks duplicate grade requests while saving', async () => {
    mocks.listSubmissions.mockResolvedValue([pendingSubmission]);
    let resolveGrade!: (value: typeof pendingSubmission) => void;
    mocks.gradeSubmission.mockReturnValue(
      new Promise((resolve) => {
        resolveGrade = resolve;
      })
    );

    render(<InstructorDashboard />);
    expect(await screen.findByText('Total Students Assigned')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Grading' }));
    expect(await screen.findByText('Student One')).toBeTruthy();
    expect(mocks.listSubmissions).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByPlaceholderText('Grade (e.g. 85/100)'), {
      target: { value: '95/100' },
    });
    fireEvent.change(screen.getByPlaceholderText('Feedback'), {
      target: { value: 'Great work' },
    });
    const saveButton = screen.getByRole('button', { name: 'Save Grade' });
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);

    expect(mocks.gradeSubmission).toHaveBeenCalledTimes(1);
    expect(mocks.gradeSubmission).toHaveBeenCalledWith(
      'submission-1',
      '95/100',
      'Great work',
      'graded'
    );
    expect(
      (screen.getByRole('button', { name: 'Saving...' }) as HTMLButtonElement).disabled
    ).toBe(true);

    resolveGrade({
      ...pendingSubmission,
      status: 'graded',
      grade: '95/100',
      feedback: 'Great work',
    });
    await waitFor(() => expect(screen.getByText(/Status: graded/)).toBeTruthy());
    expect(
      mocks.listDocuments.mock.calls.some(
        ([collection]) => collection === 'assignments' || collection === 'submissions'
      )
    ).toBe(false);
  });

  it('shows server authorization errors when grading is denied', async () => {
    mocks.listSubmissions.mockResolvedValue([pendingSubmission]);
    mocks.gradeSubmission.mockRejectedValue(
      new Error('You are not authorized to grade this submission.')
    );

    render(<InstructorDashboard />);
    expect(await screen.findByText('Total Students Assigned')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Grading' }));
    expect(await screen.findByText('Student One')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save Grade' }));

    expect(
      await screen.findByText('You are not authorized to grade this submission.')
    ).toBeTruthy();
  });
});
