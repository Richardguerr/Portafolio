/** @type {import('tailwindcss').Config} */
export default {
	content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
	darkMode: 'class',
	theme: {
		extend: {
			fontFamily: {
				display: ['"Space Grotesk Variable"', '"Onest Variable"', 'system-ui', 'sans-serif'],
			},
			keyframes: {
				marquee: {
					from: { transform: 'translateX(0)' },
					to: { transform: 'translateX(-50%)' },
				},
				float: {
					'0%, 100%': { transform: 'translateY(0)' },
					'50%': { transform: 'translateY(-12px)' },
				},
				'gradient-x': {
					'0%, 100%': { backgroundPosition: '0% 50%' },
					'50%': { backgroundPosition: '100% 50%' },
				},
				blob: {
					'0%, 100%': { transform: 'translate(0, 0) scale(1)' },
					'33%': { transform: 'translate(40px, -60px) scale(1.1)' },
					'66%': { transform: 'translate(-30px, 30px) scale(0.95)' },
				},
				blink: {
					'0%, 100%': { opacity: '1' },
					'50%': { opacity: '0' },
				},
			},
			animation: {
				marquee: 'marquee 45s linear infinite',
				float: 'float 6s ease-in-out infinite',
				'gradient-x': 'gradient-x 6s ease infinite',
				blob: 'blob 18s ease-in-out infinite',
				blink: 'blink 1s step-end infinite',
			},
		},
	},
	plugins: [],
}
