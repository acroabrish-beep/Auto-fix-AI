// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useRole: vi.fn(),
  navigate: vi.fn(),
  listDocuments: vi.fn(),
  countDocuments: vi.fn(),
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  assignInstructor: vi.fn(),
  createManagedProfile: vi.fn(),
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => mocks.useAuth(),
}));
vi.mock('../../hooks/useRole', () => ({
  useRole: () => mocks.useRole(),
}));
vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));
vi.mock('../../services/database', () => ({
  databaseService: {
    listDocuments: mocks.listDocuments,
    countDocuments: mocks.countDocuments,
    createDocument: mocks.createDocument,
    updateDocument: mocks.updateDocument,
  },
  COLLECTIONS: {
    PROFILES: 'profiles',
    LEARNING_MODULES: 'learning_modules',
    DEPARTMENTS: 'departments',
    PROGRAMS: 'programs',
    ASSIGNMENTS: 'assignments',
    SUBMISSIONS: 'submissions',
    CERTIFICATES: 'certificates',
  },
  Query: { equal: (...args: unknown[]) => args },
  assignmentsService: { assignInstructor: mocks.assignInstructor },
}));
vi.mock('../../services/database/profiles', () => ({
  profilesService: { createManagedProfile: mocks.createManagedProfile },
}));

import { SchoolDashboard } from './SchoolDashboard';

const instructorProfile = {
  $id: 'profile-i2',
  userId: 'instructor-2',
  fullName: 'Instructor Two',
  email: 'i2@example.test',
  phone: '000',
  role: 'instructor',
  status: 'active',
  institutionId: 'inst-A',
  departmentId: 'dept-A',
};
const course = {
  $id: 'course-1',
  title: 'Course 1',
  description: 'First course',
  programId: 'program-1',
};
const authValue = {
  user: { $id: 'tvet-1', name: 'TVET Admin', email: 'admin@example.test' },
  profile: {
    $id: 'profile-tvet-1',
    userId: 'tvet-1',
    fullName: 'TVET Admin',
    email: 'admin@example.test',
    role: 'tvet_admin',
    institutionId: 'inst-A',
  },
  loading: false,
  isAuthenticated: true,
  signOut: vi.fn(),
  refreshUser: vi.fn(),
};

describe('SchoolDashboard LMS authorization integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue(authValue);
    mocks.useRole.mockReturnValue({ role: 'tvet_admin' });
    mocks.countDocuments.mockResolvedValue(0);
    mocks.listDocuments.mockImplementation((collection: string) => {
      if (collection === 'profiles') return Promise.resolve([instructorProfile]);
      if (collection === 'learning_modules') return Promise.resolve([course]);
      return Promise.resolve([]);
    });
    mocks.assignInstructor.mockResolvedValue({ $id: 'assignment-link' });
  });

  afterEach(() => {
    cleanup();
  });

  it('assigns an instructor through the server and avoids duplicate requests while saving', async () => {
    let resolveAssign!: (value: { $id: string }) => void;
    mocks.assignInstructor.mockReturnValue(
      new Promise((resolve) => {
        resolveAssign = resolve;
      })
    );

    render(<SchoolDashboard />);
    expect(await screen.findByText('Total Students')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Manage Instructors' }));
    const heading = await screen.findByRole('heading', { name: 'Assign Instructor to Course' });
    const section = heading.closest('div');
    expect(section).not.toBeNull();
    const selects = within(section!).getAllByRole('combobox');
    expect(selects).toHaveLength(2);

    fireEvent.change(selects[0], { target: { value: 'instructor-2' } });
    fireEvent.change(selects[1], { target: { value: 'course-1' } });
    const assignButton = within(section!).getByRole('button', { name: 'Assign Instructor' });
    fireEvent.click(assignButton);
    fireEvent.click(assignButton);

    expect(mocks.assignInstructor).toHaveBeenCalledTimes(1);
    expect(mocks.assignInstructor).toHaveBeenCalledWith('instructor-2', 'course-1');
    expect(
      (within(section!).getByRole('button', { name: 'Assigning...' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(mocks.createDocument).not.toHaveBeenCalled();

    resolveAssign({ $id: 'assignment-link' });
    await waitFor(() =>
      expect(
        (within(section!).getByRole('button', { name: 'Assign Instructor' }) as HTMLButtonElement)
          .disabled
      ).toBe(false)
    );
    expect((selects[0] as HTMLSelectElement).value).toBe('');
    expect((selects[1] as HTMLSelectElement).value).toBe('');
  });

  it('shows server denial errors and never falls back to direct assignment writes', async () => {
    mocks.assignInstructor.mockRejectedValue(
      new Error('Instructor belongs to a different institution.')
    );

    render(<SchoolDashboard />);
    expect(await screen.findByText('Total Students')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Manage Instructors' }));
    const heading = await screen.findByRole('heading', { name: 'Assign Instructor to Course' });
    const section = heading.closest('div');
    expect(section).not.toBeNull();
    const selects = within(section!).getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'instructor-2' } });
    fireEvent.change(selects[1], { target: { value: 'course-1' } });
    fireEvent.click(within(section!).getByRole('button', { name: 'Assign Instructor' }));

    expect(
      await screen.findByText('Instructor belongs to a different institution.')
    ).toBeTruthy();
    expect(mocks.createDocument).not.toHaveBeenCalled();
  });
});
