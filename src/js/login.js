import { api } from './api.js'
import { guardarSesion, obtenerUsuario } from './sesion.js'
import { puedeEntrar } from './permisos.js'

if (obtenerUsuario()) location.replace('home.html')

const formulario = document.querySelector('#form-login')
const boton = formulario.querySelector('#button')
const textoBoton = boton.textContent
const password = formulario.querySelector('#password')
const toggle = formulario.querySelector('.login-form__toggle')

/* El mensaje de error se muestra en el banner del diseño (#login-alerta). */
const error = document.querySelector('#login-alerta')
const errorTitulo = error.querySelector('.login-form__alert-title')
const errorTexto = error.querySelector('.login-form__alert-text')

function mostrarError(mensaje) {
    errorTitulo.textContent = 'No pudimos iniciar sesión'
    errorTexto.textContent = mensaje
    error.hidden = false
}

/* Mostrar / ocultar contraseña */
toggle.addEventListener('click', () => {
    const visible = password.type === 'text'
    password.type = visible ? 'password' : 'text'
    toggle.setAttribute('aria-pressed', String(!visible))
    toggle.setAttribute('aria-label', visible ? 'Mostrar contraseña' : 'Ocultar contraseña')
    toggle.querySelector('use').setAttribute('href', `#${visible ? 'eye' : 'eye-off'}`)
})

formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault()
    error.hidden = true

    const { email, password: contrasena } = Object.fromEntries(new FormData(formulario))
    if (!email.trim() || !contrasena) {
        mostrarError('Escribe tu correo y tu contraseña.')
        return
    }

    boton.disabled = true
    boton.textContent = 'Entrando...'

    try {
        const respuesta = await api.post('/api/auth/login', { email: email.trim(), password: contrasena })

        if (!puedeEntrar('home', respuesta.user.role)) {
            throw new Error('Tu cuenta no tiene acceso al sistema interno.')
        }

        guardarSesion(respuesta.token, respuesta.user)
        location.href = 'home.html'
    } catch (e) {
        mostrarError(e.message)
    } finally {
        boton.disabled = false
        boton.textContent = textoBoton
    }
})
