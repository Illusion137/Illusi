import usePTheme from '@hooks/usePTheme';
import type { Prefs } from '@illusive/prefs';
import { Canvas, Circle, Group, LinearGradient, Path, rect, RoundedRect, Skia, vec } from '@shopify/react-native-skia';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useEntrance } from './RewindPrimitives';

const month_initials = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function smooth_path(points: { x: number; y: number }[]) {
	const path = Skia.PathBuilder.Make();
	if (points.length === 0) return path.build();
	path.moveTo(points[0].x, points[0].y);
	for (let i = 1; i < points.length; i++) {
		const prev = points[i - 1];
		const point = points[i];
		const mid_x = (prev.x + point.x) / 2;
		path.cubicTo(mid_x, prev.y, mid_x, point.y, point.x, point.y);
	}
	return path.build();
}

export function MonthChart(props: { values: number[]; width: number; height: number }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const progress = useEntrance(200, 1400);
	const max = Math.max(...props.values, 1);
	const peak = props.values.indexOf(Math.max(...props.values));
	const pad = 10;
	const chart_height = props.height - 24;
	const points = props.values.map((value, index) => ({
		x: pad + (index / 11) * (props.width - pad * 2),
		y: pad + (1 - value / max) * (chart_height - pad * 2)
	}));
	const line = smooth_path(points);
	const area = Skia.PathBuilder.MakeFromPath(line).lineTo(points[11].x, chart_height).lineTo(points[0].x, chart_height).close().build();

	const area_opacity = useDerivedValue(() => interpolate(progress.value, [0.4, 1], [0, 1], 'clamp'));
	const dot_radius = useDerivedValue(() => interpolate(progress.value, [0.85, 1], [0, 5], 'clamp'));

	return (
		<View style={{ width: props.width, height: props.height }}>
			<Canvas style={{ width: props.width, height: chart_height }}>
				{[0.25, 0.5, 0.75].map(ratio => (
					<RoundedRect key={ratio} x={pad} y={pad + ratio * (chart_height - pad * 2)} width={props.width - pad * 2} height={0.5} r={0} color={colors.text + '1a'} />
				))}
				<Group opacity={area_opacity}>
					<Path path={area}>
						<LinearGradient start={vec(0, 0)} end={vec(0, chart_height)} colors={[colors.primary + '55', colors.primary + '00']} />
					</Path>
				</Group>
				<Path path={line} style="stroke" strokeWidth={2.5} strokeCap="round" strokeJoin="round" color={colors.primary} end={progress} />
				<Circle cx={points[peak].x} cy={points[peak].y} r={dot_radius} color={colors.primary} />
			</Canvas>
			<View style={[styles.month_labels, { paddingHorizontal: pad - 6 }]}>
				{month_initials.map((label, index) => (
					<Text key={`${label}${index}`} style={[styles.axis_label, index === peak && styles.axis_label_peak]}>
						{label}
					</Text>
				))}
			</View>
		</View>
	);
}

export function HourClock(props: { values: number[]; size: number }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const progress = useEntrance(200, 1200);
	const max = Math.max(...props.values, 1);
	const peak = props.values.indexOf(Math.max(...props.values));
	const center = props.size / 2;
	const inner = props.size * 0.22;
	const outer = props.size * 0.48;
	const values = props.values;

	function bars(only_peak: boolean) {
		'worklet';
		const path = Skia.PathBuilder.Make();
		for (let hour = 0; hour < 24; hour++) {
			if ((hour === peak) !== only_peak) continue;
			const length = Math.max(0.04, values[hour] / max) * (outer - inner) * progress.value;
			const angle = (hour / 24) * Math.PI * 2 - Math.PI / 2;
			path.moveTo(center + Math.cos(angle) * inner, center + Math.sin(angle) * inner);
			path.lineTo(center + Math.cos(angle) * (inner + length), center + Math.sin(angle) * (inner + length));
		}
		return path.build();
	}

	const base_bars = useDerivedValue(() => bars(false));
	const peak_bars = useDerivedValue(() => bars(true));
	const stroke = ((Math.PI * 2 * inner) / 24) * 0.6;

	return (
		<View style={{ width: props.size, height: props.size }}>
			<Canvas style={{ width: props.size, height: props.size }}>
				<Circle cx={center} cy={center} r={outer} style="stroke" strokeWidth={0.5} color={colors.text + '1a'} />
				<Path path={base_bars} style="stroke" strokeWidth={stroke} strokeCap="round" color={colors.text + '40'} />
				<Path path={peak_bars} style="stroke" strokeWidth={stroke} strokeCap="round" color={colors.primary} />
			</Canvas>
			{[0, 6, 12, 18].map((hour) => {
				const angle = (hour / 24) * Math.PI * 2 - Math.PI / 2;
				const radius = inner - 18;
				return (
					<Text key={hour} style={[styles.clock_label, { left: center + Math.cos(angle) * radius - 20, top: center + Math.sin(angle) * radius - 8 }]}>
						{hour === 0 ? '12a' : hour === 12 ? '12p' : hour < 12 ? `${hour}a` : `${hour - 12}p`}
					</Text>
				);
			})}
		</View>
	);
}

function WeekdayBar(props: { value: number; max: number; label: string; index: number; is_peak: boolean; height: number }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const progress = useEntrance(300 + props.index * 50, 700);
	const animated_style = useAnimatedStyle(() => ({ height: Math.max(4, (props.value / props.max) * props.height) * progress.value }));
	return (
		<View style={styles.weekday_column}>
			<View style={{ height: props.height, justifyContent: 'flex-end' }}>
				<Animated.View style={[styles.weekday_bar, { backgroundColor: props.is_peak ? colors.primary : colors.text + '40' }, animated_style]} />
			</View>
			<Text style={[styles.weekday_label, props.is_peak && styles.axis_label_peak]}>{props.label}</Text>
		</View>
	);
}

export function WeekdayBars(props: { values: number[]; labels: string[]; height: number }) {
	const max = Math.max(...props.values, 1);
	const peak = props.values.indexOf(Math.max(...props.values));
	return (
		<View style={{ flexDirection: 'row', width: '100%' }}>
			{props.values.map((value, index) => (
				<WeekdayBar key={props.labels[index]} value={value} max={max} label={props.labels[index]} index={index} is_peak={index === peak} height={props.height} />
			))}
		</View>
	);
}

export function YearHeatmap(props: { day_plays: number[]; year: number; width: number }) {
	const { colors } = usePTheme();
	const progress = useEntrance(200, 1400);
	const first_weekday = new Date(props.year, 0, 1).getDay();
	const columns = Math.ceil((props.day_plays.length + first_weekday) / 7);
	const gap = 2;
	const cell = Math.floor((props.width - gap * (columns - 1)) / columns);
	const grid_width = columns * cell + (columns - 1) * gap;
	const grid_height = 7 * cell + 6 * gap;
	const sorted = props.day_plays.filter(v => v > 0).sort((a, b) => a - b);
	const high = sorted[Math.floor(sorted.length * 0.9)] ?? 1;
	const clip = useDerivedValue(() => rect(0, 0, grid_width * progress.value, grid_height));

	const levels = [0.3, 0.55, 0.78, 1];
	const level_alpha = ['55', '88', 'bb', 'ff'];
	const empty_builder = Skia.PathBuilder.Make();
	const level_builders = levels.map(() => Skia.PathBuilder.Make());
	props.day_plays.forEach((plays, day) => {
		const slot = day + first_weekday;
		const cell_rect = Skia.RRectXY(rect(Math.floor(slot / 7) * (cell + gap), (slot % 7) * (cell + gap), cell, cell), cell * 0.25, cell * 0.25);
		if (plays === 0) {
			empty_builder.addRRect(cell_rect);
			return;
		}
		const intensity = Math.min(1, plays / Math.max(1, high));
		const level = levels.findIndex(threshold => intensity <= threshold);
		level_builders[level === -1 ? levels.length - 1 : level].addRRect(cell_rect);
	});
	const empty_path = empty_builder.build();
	const level_paths = level_builders.map(builder => builder.build());

	return (
		<Canvas style={{ width: grid_width, height: grid_height }}>
			<Path path={empty_path} color={colors.text + '12'} />
			<Group clip={clip}>
				{level_paths.map((path, index) => (
					<Path key={index} path={path} color={colors.primary + level_alpha[index]} />
				))}
			</Group>
		</Canvas>
	);
}

function ShareBar(props: { label: string; share: number; max: number; index: number }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const progress = useEntrance(250 + props.index * 90, 800);
	const animated_style = useAnimatedStyle(() => ({ width: `${Math.max(3, (props.share / props.max) * 100 * progress.value)}%` }));
	return (
		<View style={{ gap: 6 }}>
			<View style={styles.share_row}>
				<Text style={styles.share_label} numberOfLines={1}>
					{props.label}
				</Text>
				<Text style={styles.share_value}>{`${Math.round(props.share * 100)}%`}</Text>
			</View>
			<View style={styles.share_track}>
				<Animated.View style={[styles.share_fill, animated_style]} />
			</View>
		</View>
	);
}

export function ShareBars(props: { items: { label: string; share: number }[] }) {
	const max = Math.max(...props.items.map(item => item.share), 0.01);
	return (
		<View style={{ gap: 14, width: '100%' }}>
			{props.items.map((item, index) => (
				<ShareBar key={item.label} label={item.label} share={item.share} max={max} index={index} />
			))}
		</View>
	);
}

export function ProgressRing(props: { progress: SharedValue<number>; scale?: number; size: number; stroke: number }) {
	const { colors } = usePTheme();
	const center = props.size / 2;
	const scale = props.scale ?? 1;
	const end = useDerivedValue(() => props.progress.value * scale);
	const path = Skia.PathBuilder.Make().addCircle(center, center, center - props.stroke / 2).build();
	return (
		<Canvas style={[StyleSheet.absoluteFill, { width: props.size, height: props.size }]}>
			<Group transform={[{ rotate: -Math.PI / 2 }]} origin={vec(center, center)}>
				<Path path={path} style="stroke" strokeWidth={props.stroke} color={colors.text + '1a'} />
				<Path path={path} style="stroke" strokeWidth={props.stroke} strokeCap="round" color={colors.primary} end={end} />
			</Group>
		</Canvas>
	);
}

const theme_styles = (colors: Prefs.Theme['colors']) =>
	StyleSheet.create({
		month_labels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
		axis_label: { color: colors.subtext, fontSize: 12, width: 12, textAlign: 'center' },
		axis_label_peak: { color: colors.primary, fontWeight: 'bold' },
		clock_label: { position: 'absolute', width: 40, textAlign: 'center', color: colors.subtext, fontSize: 11 },
		weekday_column: { alignItems: 'center', gap: 6, flex: 1 },
		weekday_bar: { width: 16, borderRadius: 4 },
		weekday_label: { color: colors.subtext, fontSize: 12 },
		share_row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
		share_label: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
		share_value: { color: colors.subtext, fontSize: 14 },
		share_track: { height: 6, borderRadius: 3, backgroundColor: colors.text + '14', overflow: 'hidden' },
		share_fill: { height: 6, borderRadius: 3, backgroundColor: colors.primary }
	});
