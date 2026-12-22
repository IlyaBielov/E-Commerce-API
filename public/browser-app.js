const loginFormDOM = document.querySelector('.form');
const emailInput = document.querySelector('.email-input');
const passwordInput = document.querySelector('.password-input');
const submitBtn = document.querySelector('.submit-btn');
const testingBtn = document.querySelector('.testing-btn');
const logoutBtn = document.querySelector('.logout-btn');
const authStatus = document.querySelector('.auth-status');

const request = async (path, options) => {
  const response = await fetch(path, { cache: 'no-store', ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.msg || `Request failed (HTTP ${response.status}).`);
  }
  return data;
};

loginFormDOM.addEventListener('submit', async (e) => {
  e.preventDefault();
  authStatus.textContent = 'Signing in…';
  submitBtn.disabled = true;
  try {
    const { user } = await request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-type': 'application/json',
      },
      body: JSON.stringify({
        email: emailInput.value,
        password: passwordInput.value,
      }),
    });
    loginFormDOM.reset();
    authStatus.textContent = `Signed in as ${user.name} (${user.role}).`;
  } catch (error) {
    authStatus.textContent = `Sign-in failed. ${error.message}`;
  } finally {
    submitBtn.disabled = false;
  }
});

testingBtn.addEventListener('click', async () => {
  try {
    const { user } = await request('/api/v1/users/showMe');
    authStatus.textContent = `Session active for ${user.name} (${user.role}).`;
  } catch (error) {
    authStatus.textContent = `Session check failed. ${error.message}`;
  }
});
logoutBtn.addEventListener('click', async () => {
  try {
    await request('/api/v1/auth/logout');
    authStatus.textContent = 'Signed out.';
  } catch (error) {
    authStatus.textContent = `Sign-out failed. ${error.message}`;
  }
});
