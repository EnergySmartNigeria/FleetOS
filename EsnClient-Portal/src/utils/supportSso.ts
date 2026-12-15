export const SUPPORT_PORTAL_BASE = 'https://support.energysmartng.com';

export const getFleetOsEnv = (): 'staging' | 'prod' => {
  if (typeof window !== 'undefined' && window.location.hostname.startsWith('staging-')) {
    return 'staging';
  }
  return 'prod';
};

/**
 * Opens ESN Support Portal in a new tab with seamless 1-click POST SSO
 * (passes the active FleetOS JWT via POST body rather than URL query string).
 */
export const openSupportPortalSso = (
  isLite: boolean,
  next: 'index.php' | 'submit-ticket.php' = 'index.php'
) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  if (!token || token === 'undefined' || token === 'null') {
    window.open(`${SUPPORT_PORTAL_BASE}/${next}`, '_blank', 'noopener,noreferrer');
    return;
  }

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = `${SUPPORT_PORTAL_BASE}/sso.php`;
  form.target = '_blank';
  form.style.display = 'none';

  const fields: Record<string, string> = {
    token,
    tier: isLite ? 'FLEETOS_LITE' : 'FLEETOS',
    env: getFleetOsEnv(),
    next,
  };

  Object.entries(fields).forEach(([k, v]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = k;
    input.value = v;
    form.appendChild(input);
  });

  document.body.appendChild(form);
  form.submit();
  setTimeout(() => {
    form.remove();
  }, 1000);
};
