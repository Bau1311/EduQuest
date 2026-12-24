import { apiClient } from './client';
import type {
  ApiResponse,
  Course,
  CoursePayload,
  Enrollment,
  EnrollmentStatus,
} from '../types/api';

export const coursesApi = {
  list(page = 1): Promise<ApiResponse<Course[]>> {
    return apiClient.get<ApiResponse<Course[]>>(`/courses?page=${page}`);
  },

  get(courseId: number): Promise<ApiResponse<Course>> {
    return apiClient.get<ApiResponse<Course>>(`/courses/${courseId}`);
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

  listEnrollments(courseId: number, page = 1): Promise<ApiResponse<Enrollment[]>> {
    return apiClient.get<ApiResponse<Enrollment[]>>(
      `/courses/${courseId}/enrollments?page=${page}`,
    );
  },

  enrollStudent(courseId: number, studentId: number): Promise<ApiResponse<Enrollment>> {
    return apiClient.post<ApiResponse<Enrollment>>(`/courses/${courseId}/enrollments`, {
      student_id: studentId,
    });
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
