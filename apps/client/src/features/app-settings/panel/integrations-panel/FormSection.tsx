import type { ReactNode } from 'react';

import * as Panel from '../../panel-utils/PanelUtils';

import style from './AutomationForm.module.scss';

interface FormSectionProps {
  title: string;
  description: string;
  children: ReactNode;
}

/** One step of an automation: its triggers, its filter or its action */
export default function FormSection({ title, description, children }: FormSectionProps) {
  return (
    <section className={style.section}>
      <div>
        <Panel.Title>{title}</Panel.Title>
        <Panel.Description>{description}</Panel.Description>
      </div>
      {children}
    </section>
  );
}
