document.querySelector('form').onsubmit = async e => {
  e.preventDefault();
  const submit = document.querySelector('button[type=submit]');
  submit.disabled = true;
  document.querySelector('p').textContent = '';
  try {
    const res = await fetch('/admin/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': document.querySelector('[name=csrfmiddlewaretoken]').value
      },
      body: JSON.stringify({
        key: document.querySelector('input[type=password]').value
      })
    });
    if (res.ok) location.replace('/admin');
    else document.querySelector('p').textContent = res.status === 429 ?
      'Слишком много попыток. Попробуйте через 5 минут.' : 'Проверьте пароль администратора.';
  } catch {
    document.querySelector('p').textContent = 'Не удалось подключиться к серверу.'
  } finally {
    submit.disabled = false
  }
};
