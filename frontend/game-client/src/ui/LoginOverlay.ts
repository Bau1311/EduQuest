import { ApiClientError } from '../api/client';
import { authState } from '../auth/authState';

export function mountLoginOverlay(
  container: HTMLElement,
  onAuthenticated: () => void,
  onLoggedOut: () => void,
): void {
  container.innerHTML = `
    <div id="eq-login-card" style="max-width:360px;margin:4rem auto;padding:1.5rem;border:1px solid #334155;border-radius:8px;background:#1e293b;color:#f8fafc;font-family:system-ui,sans-serif;">
      <h2 style="margin-top:0;">EduQuest — Student Sign In</h2>
      <p id="eq-auth-error" style="color:#fca5a5;display:none;"></p>
      <form id="eq-login-form">
        <label style="display:block;margin-bottom:0.75rem;">
          Email
          <input id="eq-email" type="email" autocomplete="username" required style="width:100%;padding:0.5rem;margin-top:0.25rem;box-sizing:border-box;" />
        </label>
        <label style="display:block;margin-bottom:1rem;">
          Password
          <input id="eq-password" type="password" autocomplete="current-password" required style="width:100%;padding:0.5rem;margin-top:0.25rem;box-sizing:border-box;" />
        </label>
        <button type="submit" style="width:100%;padding:0.6rem;background:#3b82f6;color:#fff;border:none;border-radius:4px;cursor:pointer;">Sign In</button>
      </form>
    </div>
  `;

  const form = container.querySelector('#eq-login-form') as HTMLFormElement;
  const emailInput = container.querySelector('#eq-email') as HTMLInputElement;
  const passwordInput = container.querySelector('#eq-password') as HTMLInputElement;
  const errorBox = container.querySelector('#eq-auth-error') as HTMLParagraphElement;

  authState.subscribe((snapshot) => {
    if (snapshot.isAuthenticated) {
      container.style.display = 'none';
      onAuthenticated();
    } else {
      container.style.display = 'block';
      if (snapshot.sessionMessage) {
        errorBox.textContent = snapshot.sessionMessage;
        errorBox.style.display = 'block';
      }
      onLoggedOut();
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.style.display = 'none';

    try {
      await authState.login(emailInput.value, passwordInput.value);
      passwordInput.value = '';
    } catch (err) {
      errorBox.textContent =
        err instanceof ApiClientError ? err.message : 'Unable to sign in.';
      errorBox.style.display = 'block';
    }
  });
}
