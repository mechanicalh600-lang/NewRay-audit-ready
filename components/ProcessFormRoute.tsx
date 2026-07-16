import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { User } from '../types';
import { getPublishedProcessFormBySlug } from '../services/processFormDefinitions';
import { ProcessEntityFormPage } from './ProcessEntityFormPage';

interface Props {
  slug: string;
  user: User;
  LegacyComponent: React.ComponentType<any>;
  legacyProps?: Record<string, unknown>;
  /** فرم قدیمی (کامل) — برای ماژول‌هایی مثل دستور کار که لیست جداگانه دارند */
  preferLegacy?: boolean;
}

/** اگر فرم داینامیک منتشر شده باشد، runtime داینامیک؛ وگرنه فرم قدیمی */
export const ProcessFormRoute: React.FC<Props> = ({
  slug,
  user,
  LegacyComponent,
  legacyProps = {},
  preferLegacy = false,
}) => {
  const location = useLocation();
  const autoOpenNew = location.pathname.endsWith('/new');
  const [state, setState] = useState<'loading' | 'dynamic' | 'legacy'>(preferLegacy ? 'legacy' : 'loading');
  const [def, setDef] = useState<Awaited<ReturnType<typeof getPublishedProcessFormBySlug>>>(null);

  useEffect(() => {
    if (preferLegacy) {
      setState('legacy');
      setDef(null);
      return;
    }
    let cancelled = false;
    setState('loading');
    setDef(null);
    (async () => {
      try {
        const published = await getPublishedProcessFormBySlug(slug);
        if (cancelled) return;
        if (published) {
          setDef(published);
          setState('dynamic');
        } else {
          setState('legacy');
        }
      } catch {
        if (!cancelled) setState('legacy');
      }
    })();
    const refresh = () => {
      if (preferLegacy) return;
      void getPublishedProcessFormBySlug(slug).then(published => {
        if (published) {
          setDef(published);
          setState('dynamic');
        } else {
          setState('legacy');
        }
      });
    };
    window.addEventListener('process-modules-changed', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('process-modules-changed', refresh);
    };
  }, [slug, preferLegacy]);

  if (state === 'loading') {
    return (
      <div className="flex items-center justify-center p-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (state === 'dynamic' && def) {
    const listPath = def.form_route || `/${slug}`;
    return (
      <ProcessEntityFormPage
        key={`${slug}-${autoOpenNew ? 'new' : 'list'}`}
        def={def}
        user={user}
        autoOpenNew={autoOpenNew}
        listPath={listPath}
      />
    );
  }

  return <LegacyComponent user={user} {...legacyProps} />;
};

export default ProcessFormRoute;
