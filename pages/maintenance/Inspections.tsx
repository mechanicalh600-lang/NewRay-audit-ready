import React from 'react';
import { User } from '../../types';
import { InspectionModule } from '../../features/inspection/InspectionModule';
import { mapNewRayUserToInspection } from '../../features/inspection/integration/mapNewRayUser';

interface Props {
  user: User;
}

/** صفحه بازرسی فنی — بخشی از رای‌نو (لاگین و منو از shell اصلی) */
export const Inspections: React.FC<Props> = ({ user }) => {
  const inspectionUser = mapNewRayUserToInspection(user);
  return <InspectionModule currentUser={inspectionUser} />;
};

export default Inspections;
