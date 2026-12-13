// The tier list's DEFAULT shape: its tables, rows (qualities) and Roles (columns), their colours, and the sizes used
// to draw them. A new or cleared list starts from this shape; after that each list keeps its own copy, which players
// can rename and add to on the page. So changes here reach new lists only, not lists people have already saved.
const CaseByCaseRow = { Key: "CaseByCase", Name: "Case by case (Comments)", Color: "#7fd6ff" };

window.TierLayout = {
	Title: "Tier List Name",
	DescriptionPlaceholder: "Tier List Description",
	DescriptionMaxLength: 300,

	// Rows every table uses, unless a table gives its own Rows. Color is the row label's colour.
	Rows: [
		{ Key: "TopTier", Name: "Top Tier", Color: "#ff7f7f" },
		{ Key: "Viable", Name: "Viable", Color: "#9ee07f" },
		{ Key: "Outclassed", Name: "Outclassed", Color: "#ffdf7f" },
		{ Key: "Bad", Name: "Bad / Unusable", Color: "#b8b8c0" },
	],

	// Roles every table uses, unless a table gives its own Roles. Color fills the Role's header and tints its boxes.
	Roles: [
		{ Key: "AllRounder", Name: "All-Rounder", Color: "#d4c6f1" },
		{ Key: "Lategame", Name: "Lategame", Color: "#f8c2c2" },
		{ Key: "Midgame", Name: "Midgame", Color: "#fde7a6" },
		{ Key: "Earlygame", Name: "Earlygame", Color: "#c8e8b5" },
		{ Key: "Niche", Name: "Other", Color: "#dadada" },
	],

	Tables: [
		{ Key: "Main", Name: "Towers & Perks" },
		{ Key: "Supports", Name: "Supports", Rows: [CaseByCaseRow] },
		{ Key: "Eco", Name: "Economy", Rows: [CaseByCaseRow] },
	],

	// What players get when they add to the list's shape on the page.
	NewTable: { Name: "New Table" }, // a new table starts with the default Rows and Roles above
	NewRowName: "New Row",
	NewRoleName: "New Role",
	HeaderMaxLength: 40, // longest name for a table, row or Role
	ComboNamePlaceholder: "Combo Name", // an unnamed combo's name, on its tile and in the PNG (a tower + perk combo uses the perk's name instead)
	NewHeaderColors: ["#ff9fd0", "#9fc4ff", "#ffc98f", "#b8f0d0", "#e0b8ff", "#f0f08f"], // used in turn for new rows and Roles

	Entry: {
		CommentMaxLength: 120,
		CustomImageSize: 128, // uploaded pictures are shrunk to this many pixels so saved lists stay small
	},

	// How the list is laid out on the page.
	Page: {
		TilesPerRoleRow: 3, // every Role box is a grid of this many tiles per line; tiles are sized to fill it
		RowLabelWidth: 96, // the row-label column on the left: room for "(Comments)" on one line, while the default list still fits a 1440 px wide screen
		RoleMinWidth: 174, // no Role column gets narrower than this, in pixels
		AddRoleWidth: 26, // the narrow column right of the Role headers that holds the "+" for adding a Role
		// --old: TileGap was split into ComboGap and EntryGap so a combo reads as one unit (2026-12-13).
		// TileGap: 6,
		ComboGap: 2, // between the pictures inside one combo
		EntryGap: 3, // between separate entries (kept small so tiles can be bigger)
		BoxPadding: 4, // inside each Role box, around its entries
		ComboBacking: "#2f3038", // the shared backing behind a combo's pictures
		BoxTint: 8, // % of the Role colour mixed into its boxes
		BoxEdge: 30, // % strength of the Role colour on a box's edge
		NameMaxSize: 13, // a tile's name starts at this size and only shrinks until it fits
		ComboDropZone: 1 / 3, // a tower or perk dropped on the middle third of an entry joins it as a combo
		TileBackground: "#68696f", // grey behind every tower and perk picture, like in-game, so dark icons stay visible
		EditorTile: 64, // size of the selected entry's pictures in the sidebar editor, in pixels
		DoubleClickTime: 400, // two clicks on the same entry within this many milliseconds remove it
		DoubleClickDistance: 8, // ...as long as the mouse moved less than this many pixels between them
	},

	// Sizes for the downloaded PNG, in pixels. Same layout as the page.
	Png: {
		Width: 1600,
		// The qualities offered by the gear next to Download PNG; the first is the default. Scale = how many times
		// larger than the sizes below the PNG is drawn, so zooming in stays sharp.
		Qualities: [
			{ Name: "Max", Scale: 3 },
			{ Name: "Medium", Scale: 2 },
			{ Name: "Small", Scale: 1 },
		],
		Background: "#15161a",
		Padding: 24,
		Tile: 72, // the PNG takes its gaps and combo backing from Page above, so both match
		// --old: the PNG now uses Page.ComboGap and Page.EntryGap instead of its own gap (2026-12-13).
		// TileGap: 6,
		BoxPadding: 4,
		GridGap: 4,
		RowLabelWidth: 110,
		HeaderHeight: 30,
		TableTitleHeight: 30,
		TitleHeight: 46,
		DescriptionFont: "15px Segoe UI, Arial, sans-serif",
		DescriptionLineHeight: 20,
		GapBetweenTables: 24,
		NameBand: 17,
		NameMaxSize: 13,
		CommentLineHeight: 14,
		TitleFont: "bold 28px Segoe UI, Arial, sans-serif",
		TableTitleFont: "bold 16px Segoe UI, Arial, sans-serif",
		HeaderFont: "bold 14px Segoe UI, Arial, sans-serif",
		RowLabelFont: "bold 14px Segoe UI, Arial, sans-serif",
		CommentFont: "11px Segoe UI, Arial, sans-serif",
		BoxBase: "#1b1c21",
		// --old: the PNG now uses Page.TileBackground so pictures look the same on the page and in the PNG (2026-12-13).
		// TileBackground: "#2a2b33",
		PlusColor: "#e5484d",
		TextColor: "#17171b",
		LightTextColor: "#eceef2",
		MutedTextColor: "#9a9ca6",
		CommentColor: "#d8dae0",
	},
};
