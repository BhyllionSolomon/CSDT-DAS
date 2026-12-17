import axios from 'axios'

const LOCAL_API = 'http://localhost:8081/api'
const onThisComputer = ['localhost', '127.0.0.1'].includes(window.location.hostname)

// On your computer: the local server. On the live site: the address set on Render's website service,
// under either name (VITE_API_URL or the older VITE_API_BASE_URL). The same code works in both places.
export const API_URL = String(
    import.meta.env.VITE_API_URL ||
    import.meta.env.VITE_API_BASE_URL ||
    (onThisComputer ? LOCAL_API : '')
).replace(/\\/+$/, '')
).replace(/\/+$/, '')
const api = axios.create({
    baseURL: API_URL || '/api',
    timeout: 300000, // Render Free can take several minutes to cold-start; allow the backend to wake before failing mobile requests.
    withCredentials: true, // Send the HttpOnly refresh-session cookie; JavaScript cannot read it.
    headers: { 'Content-Type': 'application/json' },
})

// ---------------------------------------------------------------------------
// One place that keeps lists in a sensible order on every page.
// ---------------------------------------------------------------------------
const PROGRAMME_ORDER = ['CS', 'SEN', 'CYB', 'IFT']

function tidy(url, data) {
    if (!Array.isArray(data)) return data

    const path = String(url || '').split('?')[0].replace(/\\/+$/, '')

    if (path.endsWith('/programmes')) {
        const rank = (p) => {
            const i = PROGRAMME_ORDER.indexOf(String(p.code || '').toUpperCase())
            return i === -1 ? 99 : i
        }
        return [...data].sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name)))
    }

    if (path.endsWith('/levels')) {
        return [...data].sort((a, b) => Number(a.levelNumber ?? a.code) - Number(b.levelNumber ?? b.code))
    }

    if (path.endsWith('/academic-sessions') || path.endsWith('/sessions')) {
        return [...data].sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)))
    }

    return data
}

api.interceptors.request.use((config) => {
    // Let the browser/Axios generate the multipart boundary for FormData uploads.
    // The instance-wide JSON default otherwise causes Spring to reject multipart requests with HTTP 415.
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
        if (typeof config.headers.setContentType === 'function') config.headers.setContentType(false)
        else {
            delete config.headers['Content-Type']
            delete config.headers['content-type']
        }
    }

    const token = sessionStorage.getItem('csdtdas_token')
    if (token) config.headers.Authorization = `Bearer ${token}`

    // Dynamic application records must never be served from a stale browser/proxy cache.
    if ((config.method || 'get').toLowerCase() === 'get') {
        config.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate'
        config.headers.Pragma = 'no-cache'
    }
    return config
})

// Render Free services can take several minutes to wake. During that period its
// edge proxy can return 502/503/504 before the application is ready. Retry only
// safe reads and login, never arbitrary writes such as registration or payments.
const RETRYABLE_LOGIN = (config) =>
    (config.method || 'get').toLowerCase() === 'post' &&
    ['/auth/login', 'auth/login'].includes(String(config.url || '').split('?')[0])

const TRANSIENT_WAKE_STATUSES = new Set([502, 503, 504, 520, 521, 522, 523, 524])
const MAX_WAKE_RETRIES = 18
const MAX_WAKE_WAIT_MS = 240000

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const config = error.config
        const method = (config?.method || 'get').toLowerCase()
        const safeToRetry = method === 'get' || RETRYABLE_LOGIN(config || {})
        const hasNoResponse = !error.response
        const transientGatewayResponse = TRANSIENT_WAKE_STATUSES.has(error.response?.status)
        const retryCount = config?._wakeRetryCount || 0
        const wakeStartedAt = config?._wakeStartedAt || Date.now()
        const withinWakeWindow = Date.now() - wakeStartedAt < MAX_WAKE_WAIT_MS

        if (config && safeToRetry && (hasNoResponse || transientGatewayResponse) &&
            retryCount < MAX_WAKE_RETRIES && withinWakeWindow) {
            config._wakeStartedAt = wakeStartedAt
            config._wakeRetryCount = retryCount + 1
            const delay = Math.min(2000 * Math.pow(1.6, retryCount), 15000)
            await new Promise((resolve) => setTimeout(resolve, delay))
            return api.request(config)
        }

        // Refresh the short-lived access JWT using the HttpOnly rotating session cookie.
        const url = config?.url || ''
        if (error.response?.status === 401 && config && !config._sessionRetry && !url.startsWith('/auth/')) {
            config._sessionRetry = true
            try {
                const refreshed = await api.post('/auth/refresh')
                sessionStorage.setItem('csdtdas_token', refreshed.data.token)
                config.headers.Authorization = 'Bearer ' + refreshed.data.token
                return api.request(config)
            } catch {
                sessionStorage.removeItem('csdtdas_token')
                sessionStorage.removeItem('csdtdas_user')
                if (window.location.pathname !== '/login') window.location.assign('/login')
            }
        }
        return Promise.reject(error)
    }
)

export default api
