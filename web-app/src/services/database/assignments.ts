import { Assignment } from '../../types';
import { runEducationAction } from '../education/educationActions';

export interface CreateAssignmentInput {
  title: string;
  description: string;
  courseId: string;
  dueDate: string;
}

/**
 * Assignments are read and written through `education-actions`. The server
 * derives role, institution, department and instructor ownership from the
 * verified caller profile; tenant/ownership fields are never sent from here.
 */
export const assignmentsService = {
  // List assignments authorized for the signed-in caller.
  async listAssignments(_institutionId?: string, _departmentId?: string, courseId?: string) {
    const payload: Record<string, unknown> = {};
    if (courseId) payload.courseId = courseId;
    const result = await runEducationAction<Assignment[]>('list_assignments', payload);
    return Array.isArray(result) ? result : [];
  },

  // Get a single assignment if the server policy allows the caller to read it.
  async getAssignment(assignmentId: string) {
    return await runEducationAction<Assignment>('get_assignment', { assignmentId });
  },

  // Create an assignment as an instructor for one of their assigned courses.
  async createAssignment(input: CreateAssignmentInput) {
    return await runEducationAction<Assignment>('create_assignment', {
      title: input.title,
      description: input.description,
      courseId: input.courseId,
      dueDate: input.dueDate,
    });
  },

  // TVET admin workflow: link an instructor in the same institution to a course.
  async assignInstructor(instructorId: string, courseId: string) {
    return await runEducationAction<Assignment>('assign_instructor_to_course', {
      instructorId,
      courseId,
    });
  },

  // Compatibility helper: the server returns only the student's institution
  // and department scope regardless of any old client-supplied student id.
  async listStudentAssignments(_studentId?: string) {
    const result = await runEducationAction<Assignment[]>('list_assignments', {});
    return Array.isArray(result) ? result : [];
  },

  // Update only presentation fields the server permits the owning instructor
  // to change. Ownership and tenant fields are never accepted.
  async updateAssignment(assignmentId: string, data: Partial<Assignment>) {
    const payload: Record<string, unknown> = { assignmentId };
    for (const key of ['title', 'description', 'dueDate'] as const) {
      const value = data[key];
      if (typeof value === 'string') payload[key] = value;
    }
    return await runEducationAction<Assignment>('update_assignment', payload);
  },
};

export type { Assignment };
