import React from 'react';
import { HelpHint } from './FieldPropertiesEditor';

export const SectionHeader: React.FC<{ index: number; title: string; help?: string }> = ({ index, title, help }) => (
  <div className="flex items-center gap-2">
    <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold inline-flex items-center justify-center">{index}</span>
    <h3 className="font-bold text-sm">{title}</h3>
    {help ? <HelpHint text={help} /> : null}
  </div>
);
