import type { TrackAnalysisData } from '@illusive/types';
import React from 'react';
import Svg, { Line, Polygon, Text as SvgText } from 'react-native-svg';

export type VibeKey = keyof Pick<TrackAnalysisData, 'valence' | 'energy' | 'arousal' | 'danceability' | 'brightness' | 'liveness' | 'speechiness' | 'instrumentalness' | 'acousticness'>;

export const VIBES_AXES: { key: VibeKey; label: string }[] = [
	{ key: 'valence', label: 'Valence' },
	{ key: 'energy', label: 'Energy' },
	{ key: 'arousal', label: 'Arousal' },
	{ key: 'danceability', label: 'Dance' },
	{ key: 'brightness', label: 'Bright' },
	{ key: 'liveness', label: 'Live' },
	{ key: 'speechiness', label: 'Speech' },
	{ key: 'instrumentalness', label: 'Instr.' },
	{ key: 'acousticness', label: 'Acoustic' }
];

function is_score(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

export function vibe_axes(analysis: TrackAnalysisData | undefined) {
	return VIBES_AXES.filter(({ key }) => is_score(analysis?.[key]));
}

export default function VibesRadar(props: { analysis: TrackAnalysisData | undefined; color: string; line_color: string; label_color: string; value_color: string; size?: number }) {
	const size = props.size ?? 280;
	const axes = vibe_axes(props.analysis);
	if (axes.length < 3) return null;

	const cx = size / 2;
	const cy = size / 2;
	const r_max = size * 0.3;
	const n = axes.length;
	const angle_at = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
	const point_at = (i: number, t: number) => {
		const a = angle_at(i);
		return { x: cx + Math.cos(a) * r_max * t, y: cy + Math.sin(a) * r_max * t };
	};
	const to_points = (points: { x: number; y: number }[]) => points.map(p => `${p.x},${p.y}`).join(' ');

	const values = axes.map(({ key }) => props.analysis?.[key] ?? 0);
	const grid = [0.25, 0.5, 0.75, 1.0];
	const data_points = values.map((v, i) => point_at(i, v));

	return (
		<Svg width={size} height={size}>
			{grid.map((t, idx) => (
				<Polygon
					key={`g-${idx}`}
					points={to_points(axes.map((_, i) => point_at(i, t)))}
					fill="none"
					stroke={props.line_color}
					strokeWidth={t === 1 ? 1 : 0.5}
					strokeDasharray={t === 1 ? undefined : [2, 3]}
				/>
			))}
			{axes.map((_, i) => {
				const p = point_at(i, 1);
				return <Line key={`a-${i}`} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={props.line_color} strokeWidth={0.5} />;
			})}
			<Polygon points={to_points(data_points)} fill={props.color + '33'} stroke={props.color} strokeWidth={1.25} strokeLinejoin="round" />
			{axes.map(({ label }, i) => {
				const cos = Math.cos(angle_at(i));
				const lp = point_at(i, 1.22);
				const anchor = cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle';
				return (
					<React.Fragment key={`l-${i}`}>
						<SvgText fill={props.label_color} fontSize={11} textAnchor={anchor} transform={[{ translateX: lp.x }, { translateY: lp.y - 1 }]}>
							{label}
						</SvgText>
						<SvgText fill={props.value_color} fontSize={12} fontWeight="600" textAnchor={anchor} transform={[{ translateX: lp.x }, { translateY: lp.y + 12 }]}>
							{Math.round(values[i] * 100)}
						</SvgText>
					</React.Fragment>
				);
			})}
		</Svg>
	);
}
