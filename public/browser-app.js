const form = document.querySelector('.form');
const statusText = document.querySelector('output');
const buttons = document.querySelectorAll('button');

async function request(path, credentials) {
  buttons.forEach(button => button.disabled = true);
  statusText.textContent = 'Зачекайте…';
  try {
    const options = { cache: 'no-store' };
    if (credentials) {
      options.method = 'POST';
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(credentials);
    }

    // Браузер сам надсилає підписану cookie разом із запитами до нашого API.
    const response = await fetch('/api/v1' + path, options);
    const data = await response.json();
    if (response.status === 401) {
      statusText.textContent = credentials
        ? 'Неправильний email або пароль.'
        : 'Увійдіть, щоб переглянути профіль.';
    } else if (!response.ok) {
      statusText.textContent = data.msg || 'Не вдалося виконати запит.';
    } else if (data.user) {
      statusText.textContent = data.user.name + ' · ' + data.user.role;
      if (credentials) form.reset();
    } else {
      form.reset();
      statusText.textContent = 'Ви вийшли з акаунта.';
    }
  } catch {
    statusText.textContent = 'Не вдалося отримати відповідь API.';
  } finally {
    buttons.forEach(button => button.disabled = false);
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  request('/auth/login', Object.fromEntries(new FormData(form)));
});
document.querySelector('#profile').onclick = () => request('/users/showMe');
document.querySelector('#logout').onclick = () => request('/auth/logout');
