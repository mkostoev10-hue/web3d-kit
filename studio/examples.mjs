// The examples reuse the gallery's original GLBs. No duplicate model files or
// remote assets are needed. Placements are in the first model's scene units.
const paint = {
	tint: true,
	color: "#133b86",
	rimColor: "#d5b98e",
	clearcoat: 0.95,
	clearcoatRoughness: 0.09,
	metalness: 0.79,
	roughness: 0.28,
};

export const examples = [
	{
		id: "forma",
		title: "Forma Collection",
		description:
			"Pose a watch and phone independently, then edit five camera shots.",
		model: "watch",
		add: [
			{
				model: "phone",
				translation: [3.885, 0, -1.657],
				scale: 1.085,
				name: "Axis",
			},
		],
		layout: [
			{ id: 0, ry: 28, rz: -8, scale: 0.91 },
			{ id: 1, ry: -20, scale: 1.06 },
		],
		view: {
			azimuth: 4,
			elevation: 7,
			zoom: 1.22,
			background: "#161e2c",
			lightAngle: 27,
			lightHeight: 4.6,
			exposure: 1.07,
			shadow: 0.85,
		},
		tour: [
			{ label: "Front view", azimuth: 4, elevation: 7, zoom: 1.22 },
			{ label: "Crown", azimuth: 52, elevation: 25, zoom: 1.28, ms: 1500 },
			{
				label: "Lens array",
				azimuth: 162,
				elevation: 13,
				zoom: 1.16,
				ms: 2600,
			},
			{ label: "Profile", azimuth: -60, elevation: 18, zoom: 1.12, ms: 3100 },
			{ label: "Overview", azimuth: 4, elevation: 7, zoom: 1.22, ms: 1700 },
		],
	},
	{
		id: "stereo",
		title: "Listening room",
		description:
			"Arrange three models and compare finishes on matching speakers.",
		model: "turntable",
		add: [
			{
				model: "speaker",
				translation: [-0.395, 0.186, -0.07],
				scale: 1,
				name: "Left speaker",
			},
			{
				model: "speaker",
				translation: [0.395, 0.186, -0.07],
				scale: 1,
				name: "Right speaker",
			},
		],
		layout: [
			{ id: 0, z: 0.08 },
			{ id: 1, ry: 18 },
			{ id: 2, ry: -18 },
		],
		view: {
			azimuth: 16,
			elevation: 21,
			zoom: 1.42,
			background: "#eee7de",
			lightAngle: -54,
			exposure: 1.03,
		},
		tour: [
			{ label: "Stereo pair", azimuth: 16, elevation: 21, zoom: 1.42 },
			{ label: "Platter", azimuth: -4, elevation: 68, zoom: 1.92, ms: 2100 },
			{ label: "Cabinet", azimuth: -55, elevation: 15, zoom: 1.24, ms: 1800 },
			{ label: "Front view", azimuth: 0, elevation: 14, zoom: 1.4, ms: 1600 },
		],
	},
	{
		id: "lacquer",
		title: "Flux Coupé",
		description:
			"Adjust clearcoat, rim color and reflections on a metallic coupe.",
		model: "car",
		view: {
			background: "#dce5ef",
			azimuth: 39,
			elevation: 16,
			zoom: 1.26,
			lightAngle: 38,
			lightHeight: 3.5,
			...paint,
		},
		finishes: [
			{ ...paint, label: "Cobalt" },
			{
				...paint,
				label: "Vermilion",
				color: "#ce301a",
				rimColor: "#363840",
				metalness: 0.58,
			},
			{
				...paint,
				label: "Porcelain",
				color: "#e6dfcf",
				rimColor: "#58565b",
				metalness: 0.3,
				roughness: 0.4,
			},
			{
				...paint,
				label: "Forest",
				color: "#174e46",
				rimColor: "#c9a96d",
				roughness: 0.21,
			},
		],
		tour: [
			{ label: "Three-quarter view", azimuth: 39, elevation: 16, zoom: 1.26 },
			{ label: "Silhouette", azimuth: 90, elevation: 6, zoom: 1.07, ms: 1600 },
			{ label: "Roof line", azimuth: 147, elevation: 57, zoom: 1.13, ms: 2100 },
			{ label: "Tail", azimuth: 175, elevation: 12, zoom: 1.67, ms: 1400 },
		],
	},
];
