import { apiClient } from './client';
import { getAllPages } from './pagination';
import type {
  ApiResponse,
  Course,
  CoursePayload,
  Enrollment,
  EnrollmentPayload,
  EnrollmentStatus,
} from '../types/api';

export const coursesApi = {
  list(signal?: AbortSignal): Promise<Course[]> {
    return getAllPages('/courses', signal);
  },

  get(courseId: number, signal?: AbortSignal): Promise<ApiResponse<Course>> {
    return apiClient.get<ApiResponse<Course>>(`/courses/${courseId}`, signal);
  },

  create(payload: CoursePayload): Promise<ApiResponse<Course>> {
    return apiClient.post<ApiResponse<Course>>('/courses', payload);
  },

  update(courseId: number, payload: Partial<CoursePayload>): Promise<ApiResponse<Course>> {
    return apiClient.patch<ApiResponse<Course>>(`/courses/${courseId}`, payload);
  },

  archive(courseId: number): Promise<ApiResponse<Course>> {
    return apiClient.post<ApiResponse<Course>>(`/courses/${courseId}/archive`);
  },

  listEnrollments(courseId: number, signal?: AbortSignal): Promise<Enrollment[]> {
    return getAllPages(`/courses/${courseId}/enrollments`, signal);
  },

  enrollStudent(
    courseId: number,
    studentOrPayload: number | EnrollmentPayload,
  ): Promise<ApiResponse<Enrollment>> {
    const payload: EnrollmentPayload =
      typeof studentOrPayload === 'number'
        ? { student_id: studentOrPayload }
        : studentOrPayload;
    return apiClient.post<ApiResponse<Enrollment>>(`/courses/${courseId}/enrollments`, payload);
  },

  updateEnrollmentStatus(
    courseId: number,
    enrollmentId: number,
    status: EnrollmentStatus,
  ): Promise<ApiResponse<Enrollment>> {
    return apiClient.patch<ApiResponse<Enrollment>>(
      `/courses/${courseId}/enrollments/${enrollmentId}`,
      { status },
    );
  },
};
