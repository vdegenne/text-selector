import '@mahmoodkhalil/material-web-3-demo/labs/gb/components/snackbar/md-gb-snackbar-host.js'

import type {
	ShowSnackbarOptions,
	SnackbarHostElement,
	SnackbarResult,
} from '@mahmoodkhalil/material-web-3-demo/labs/gb/components/snackbar/snackbar-host-element.js'

let host: SnackbarHostElement | null = null

function getHost() {
	if (!host) {
		host = document.createElement('md-gb-snackbar-host') as SnackbarHostElement

		document.body.append(host)
	}

	return host
}

export function toast(
	options: string | ShowSnackbarOptions,
): Promise<SnackbarResult> {
	return getHost().showSnackbar({
		...(typeof options === 'string' ? { message: options } : options),
		replace: typeof options === 'string' ? true : (options.replace ?? true),
	})
}

export function dismissToasts() {
	host?.dismissAll()
}
