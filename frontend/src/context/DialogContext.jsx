import { createContext, useCallback, useContext, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

const DialogContext = createContext(null)

export function DialogProvider({ children }) {
    const [dialog, setDialog] = useState(null)

    const close = useCallback((value) => {
        setDialog((current) => {
            current?.resolve?.(value)
            return null
        })
    }, [])

    const confirm = useCallback((message, options = {}) => new Promise((resolve) => {
        setDialog({ type: 'confirm', message, title: options.title || 'Please confirm', confirmText: options.confirmText || 'Continue', cancelText: options.cancelText || 'Cancel', danger: !!options.danger, resolve })
    }), [])

    const alert = useCallback((message, options = {}) => new Promise((resolve) => {
        setDialog({ type: 'alert', message, title: options.title || 'Notification', confirmText: options.confirmText || 'OK', resolve })
    }), [])

    const prompt = useCallback((message, defaultValue = '', options = {}) => new Promise((resolve) => {
        setDialog({ type: 'prompt', message, title: options.title || 'Additional information required', confirmText: options.confirmText || 'Submit', cancelText: options.cancelText || 'Cancel', defaultValue, resolve })
    }), [])

    return (
        <DialogContext.Provider value={{ confirm, alert, prompt }}>
            {children}
            {dialog && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
                     role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(dialog.type === 'confirm' ? false : null) }}>
                    <section role="dialog" aria-modal="true" aria-labelledby="app-dialog-title"
                             className="card animate-in w-full max-w-md overflow-hidden shadow-2xl">
                        <div className="flex items-start gap-3 border-b theme-border p-5">
                            <div className={`mt-0.5 rounded-full p-2 ${dialog.danger ? 'bg-red-500/10 text-red-500' : 'bg-blue-500/10 text-blue-500'}`}>
                                {dialog.danger ? <AlertCircle size={21}/> : dialog.type === 'alert' ? <Info size={21}/> : <CheckCircle2 size={21}/>}
                            </div>
                            <div className="min-w-0 flex-1">
                                <h2 id="app-dialog-title" className="text-base font-bold">{dialog.title}</h2>
                                <p className="mt-2 whitespace-pre-line text-sm leading-6 theme-text-muted">{dialog.message}</p>
                            </div>
                            <button type="button" aria-label="Close dialog" onClick={() => close(dialog.type === 'confirm' ? false : null)}
                                    className="rounded-lg p-1 theme-text-muted hover:bg-black/5"><X size={18}/></button>
                        </div>
                        {dialog.type === 'prompt' && (
                            <div className="px-5 pt-4">
                                <textarea id="app-dialog-input" autoFocus defaultValue={dialog.defaultValue}
                                          onChange={(event) => { dialog.inputValue = event.target.value }}
                                          className="w-full min-h-24 rounded-lg border theme-border p-3 text-sm"
                                          placeholder="Enter your response…"/>
                            </div>
                        )}
                        <div className="flex justify-end gap-2 p-5 pt-4">
                            {dialog.type !== 'alert' && (
                                <button type="button" onClick={() => close(dialog.type === 'confirm' ? false : null)}
                                        className="rounded-lg border theme-border px-4 py-2 text-sm font-medium">
                                    {dialog.cancelText}
                                </button>
                            )}
                            <button type="button" autoFocus onClick={() => close(dialog.type === 'confirm' ? true : dialog.type === 'prompt' ? (dialog.inputValue ?? dialog.defaultValue) : true)}
                                    className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${dialog.danger ? 'bg-red-600 hover:bg-red-700' : 'accent-gradient'}`}>
                                {dialog.confirmText}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </DialogContext.Provider>
    )
}

export function useDialog() {
    const value = useContext(DialogContext)
    if (!value) throw new Error('useDialog must be used inside DialogProvider')
    return value
}
