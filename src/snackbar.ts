import '@mahmoodkhalil/material-web-3-demo/labs/gb/components/snackbar/md-gb-snackbar-host.js'

import type {
	ShowSnackbarOptions,
	SnackbarHostElement,
	SnackbarResult,
} from '@mahmoodkhalil/material-web-3-demo/labs/gb/components/snackbar/snackbar-host-element.js'

type ToastOptions = Omit<ShowSnackbarOptions, 'message'>

let host: SnackbarHostElement | null = null

function getHost() {
	if (!host) {
		host = document.createElement('md-gb-snackbar-host') as SnackbarHostElement

		document.body.append(host)
	}

	return host
}

export function toast(): Promise<SnackbarResult>
export function toast(
	message: string,
	options?: ToastOptions,
): Promise<SnackbarResult>
export function toast(options: ShowSnackbarOptions): Promise<SnackbarResult>

export function toast(
	messageOrOptions?: string | ShowSnackbarOptions,
	options: ToastOptions = {},
): Promise<SnackbarResult> {
	const config: ShowSnackbarOptions =
		typeof messageOrOptions === 'string'
			? { ...options, message: messageOrOptions }
			: (messageOrOptions ?? { message: 'hello world' })

	return getHost().showSnackbar({
		...config,
		replace: config.replace ?? true,
	})
}

export function dismissToasts() {
	host?.dismissAll()
}
