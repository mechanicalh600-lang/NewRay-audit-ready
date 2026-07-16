import { User as NewRayUser, UserRole as NewRayRole } from '../../../types';
import { User as InspectionUser, UserRole as InspectionRole } from '@inspection/types';

function mapRole(role: NewRayRole): InspectionRole {
  switch (role) {
    case NewRayRole.ADMIN:
      return 'admin';
    case NewRayRole.INSPECTOR:
      return 'operator';
    case NewRayRole.MANAGER:
      return 'manager';
    case NewRayRole.STOREKEEPER:
      return 'wearhouse';
    case NewRayRole.EXPERT:
      return 'technical';
    default:
      return 'other';
  }
}

/** نگاشت کاربر لاگین‌شدهٔ NewRay به مدل کاربر ماژول بازرسی (حالت embed) */
export function mapNewRayUserToInspection(user: NewRayUser): InspectionUser {
  return {
    code: user.personnelCode?.trim() || user.username,
    name: user.fullName,
    org: '',
    avatar_url: user.avatar,
    role: mapRole(user.role),
  };
}
