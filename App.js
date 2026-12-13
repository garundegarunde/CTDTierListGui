"use strict";

// The list's shape comes from Data/Layout.js and every pickable picture from Data/Library.js.
const Layout = window.TierLayout;
const PageSizes = Layout.Page;
const Png = Layout.Png;
const Library = window.TierLibrary;
const LibraryByKey = Object.fromEntries(Library.map((Item) => [Item.Key, Item]));
// Icon links carry the site's version (the asset-version tag in index.html), so a new upload's icons replace cached ones.
const AssetVersion = (document.querySelector('meta[name="asset-version"]') || {}).content || "dev";
for (const Item of Library) Item.Image = `${Item.Image}?v=${AssetVersion}`;
const StorageKey = "CTDTierList.v1";
const SaveFileFormat = "CTDTierList";

for (const [Name, Value] of [["--ComboGap", PageSizes.ComboGap + "px"], ["--BoxPadding", PageSizes.BoxPadding + "px"], ["--EntryGap", PageSizes.EntryGap + "px"], ["--ComboBacking", PageSizes.ComboBacking], ["--BoxTint", PageSizes.BoxTint + "%"], ["--BoxEdge", PageSizes.BoxEdge + "%"], ["--EditorTile", PageSizes.EditorTile + "px"], ["--TileBackground", PageSizes.TileBackground], ["--TilesPerRow", PageSizes.TilesPerRoleRow]]) {
	document.documentElement.style.setProperty(Name, Value);
}

// ---------- List state ----------
// TierState.Tables is this list's own shape: [{ Key, Name, Rows: [{ Key, Name, Color }], Roles: [...] }], copied from
// Layout's default on a new list, then renamed and added to by the player.
// TierState.Cells maps a cell id ("Table|Row|Role" keys) to its entries. An entry is { Pieces: [piece, ...], Comment }.
// A piece is { Key } for a library picture, or { Name, Image } for a picture the player uploaded.

// A fresh copy of Layout's default shape, with every table's Rows and Roles written out.
function MakeDefaultTables() {
	const Copy = (List) => List.map((Item) => ({ Key: Item.Key, Name: Item.Name, Color: Item.Color }));
	return Layout.Tables.map((Table) => ({
		Key: Table.Key,
		Name: Table.Name,
		Rows: Copy(Table.Rows || Layout.Rows),
		Roles: Copy(Table.Roles || Layout.Roles),
	}));
}

function MakeEmptyState() {
	return { Title: Layout.Title, Cells: {}, Tables: MakeDefaultTables() };
}

// A loaded list (from this browser or from someone's save file) is rebuilt from scratch, keeping only what the page
// itself could have made: plain text names cut to their limits, keys without "|", colours that are hex codes, library
// pictures by key, and uploaded pictures only as embedded PNG/JPEG data. Anything else is dropped. So a shared save
// file can't run code, load a picture from another website, or slip anything but colour into the page's styles.
const SafeColor = /^#[0-9a-fA-F]{3,8}$/;
const SafeKey = /^[A-Za-z0-9_-]{1,40}$/;
const SafeImage = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;

function CleanText(Value, MaxLength) {
	return typeof Value === "string" ? Value.slice(0, MaxLength) : "";
}

function CleanState(Raw) {
	const State = { Title: CleanText(Raw.Title, 60) || Layout.Title, Description: CleanText(Raw.Description, Layout.DescriptionMaxLength), Cells: {} };
	const CleanHeader = (Item, Fallback) => ({
		Key: SafeKey.test(Item && Item.Key) ? Item.Key : MakeKey(),
		Name: CleanText(Item && Item.Name, Layout.HeaderMaxLength) || Fallback,
		Color: SafeColor.test(Item && Item.Color) ? Item.Color : Layout.NewHeaderColors[0],
	});
	if (Array.isArray(Raw.Tables) && Raw.Tables.length > 0) {
		State.Tables = Raw.Tables.filter((Table) => Table && typeof Table === "object").map((Table) => {
			const Rows = (Array.isArray(Table.Rows) ? Table.Rows : []).map((Row) => CleanHeader(Row, Layout.NewRowName));
			const Roles = (Array.isArray(Table.Roles) ? Table.Roles : []).map((Role) => CleanHeader(Role, Layout.NewRoleName));
			return {
				Key: SafeKey.test(Table.Key) ? Table.Key : MakeKey(),
				Name: CleanText(Table.Name, Layout.HeaderMaxLength) || Layout.NewTable.Name,
				Rows: Rows.length ? Rows : [CleanHeader(null, Layout.NewRowName)],
				Roles: Roles.length ? Roles : [CleanHeader(null, Layout.NewRoleName)],
			};
		});
	}
	for (const [CellId, Entries] of Object.entries(Raw.Cells || {})) {
		if (!Array.isArray(Entries) || CellId.split("|").length !== 3 || !CellId.split("|").every((Part) => SafeKey.test(Part))) continue;
		const Clean = [];
		for (const Entry of Entries) {
			if (!Entry || !Array.isArray(Entry.Pieces)) continue;
			const Pieces = Entry.Pieces.map((Piece) => {
				if (Piece && typeof Piece.Key === "string") return LibraryByKey[Piece.Key] ? { Key: Piece.Key } : null;
				if (Piece && SafeImage.test(Piece.Image)) return { Name: CleanText(Piece.Name, Layout.HeaderMaxLength) || "Custom image", Image: Piece.Image };
				return null;
			}).filter(Boolean);
			if (Pieces.length === 0) continue;
			const Kept = { Pieces, Comment: CleanText(Entry.Comment, Layout.Entry.CommentMaxLength) };
			if (typeof Entry.Name === "string" && Entry.Name) Kept.Name = CleanText(Entry.Name, Layout.HeaderMaxLength);
			Clean.push(Kept);
		}
		if (Clean.length) State.Cells[CellId] = Clean;
	}
	return EnsureTables(State);
}

// Lists saved before shapes were editable have no Tables; they get the default shape, whose keys match their entries.
function EnsureTables(State) {
	if (!Array.isArray(State.Tables) || State.Tables.length === 0) State.Tables = MakeDefaultTables();
	return State;
}

function IsValidState(Candidate) {
	return Candidate !== null && typeof Candidate === "object" && typeof Candidate.Cells === "object" && Candidate.Cells !== null;
}

function LoadStateFromStorage() {
	try {
		const Saved = JSON.parse(localStorage.getItem(StorageKey));
		return IsValidState(Saved) ? CleanState(Saved) : null;
	} catch {
		return null;
	}
}

let TierState = LoadStateFromStorage() || MakeEmptyState();

function SaveStateToStorage() {
	try {
		localStorage.setItem(StorageKey, JSON.stringify(TierState));
	} catch {
		alert("Your browser ran out of room to keep this list. Use \"Save file\" to keep a copy, or remove some uploaded images.");
	}
}

function GetTables() { return TierState.Tables; }
function RowsOf(Table) { return Table.Rows; }
function RolesOf(Table) { return Table.Roles; }
function MakeCellId(TableKey, RowKey, RoleKey) { return `${TableKey}|${RowKey}|${RoleKey}`; }

function GetCellEntries(CellId) {
	if (!TierState.Cells[CellId]) TierState.Cells[CellId] = [];
	return TierState.Cells[CellId];
}

// "Towers & Perks / Top Tier / All-Rounder", plus the Role's colour, for the sidebar.
function DescribeCell(CellId) {
	const [TableKey, RowKey, RoleKey] = CellId.split("|");
	const Table = GetTables().find((Each) => Each.Key === TableKey);
	const Row = RowsOf(Table).find((Each) => Each.Key === RowKey);
	const Role = RolesOf(Table).find((Each) => Each.Key === RoleKey);
	return { Text: `${Table.Name} / ${Row.Name} / ${Role.Name}`, Color: Role.Color };
}

// The one place that turns a stored piece into the name, picture and kind to show.
function DescribePiece(Piece) {
	if (Piece.Key) {
		const Item = LibraryByKey[Piece.Key];
		return Item ? { Name: Item.Name, Image: Item.Image, Kind: Item.Kind } : { Name: `${Piece.Key} (missing)`, Image: null, Kind: "Tower" };
	}
	return { Name: Piece.Name || "Custom image", Image: Piece.Image || null, Kind: "Custom" };
}

// What an entry is called: any entry can be given its own name (e.g. "Archer Crew"). Unnamed, it gets a default
// (DefaultEntryName): a single picture is its tower or perk name; a combo of exactly one tower and one perk is called
// by the perk (Cyborg + Cyber Augment: Apex is "Cyber Augment: Apex"); any other combo is "Combo Name".
function EntryName(Entry) {
	return Entry.Name || DefaultEntryName(Entry);
}

function DefaultEntryName(Entry) {
	if (Entry.Pieces.length === 1) return ComboName(Entry.Pieces);
	return DefaultComboName(Entry) || Layout.ComboNamePlaceholder;
}

function DefaultComboName(Entry) {
	if (Entry.Pieces.length !== 2) return null;
	const Kinds = Entry.Pieces.map((Piece) => DescribePiece(Piece).Kind);
	const PerkIndex = Kinds.indexOf("Perk");
	return Kinds.includes("Tower") && PerkIndex !== -1 ? DescribePiece(Entry.Pieces[PerkIndex]).Name : null;
}

function ComboName(Pieces) {
	return Pieces.map((Piece) => DescribePiece(Piece).Name).join(" + ");
}

// How many uses each library picture has in the list, so the picker can mark what's already placed.
function CountUses() {
	const Counts = {};
	for (const Entries of Object.values(TierState.Cells)) {
		for (const Entry of Entries) for (const Piece of Entry.Pieces) if (Piece.Key) Counts[Piece.Key] = (Counts[Piece.Key] || 0) + 1;
	}
	return Counts;
}

// Every entry takes exactly one tile of room: a combo's pictures are squeezed into its one tile (the author
// 2026-12-13, "maybe we can do 2"). Comments sit under the tile and never change the room taken.
// Kept as a function so the Role column rule, the page and the PNG all ask one place.
function EntryUnits(Entry) {
	// --old: combos used to take one tile per piece, before they were squeezed into one tile.
	// return Entry.Pieces.length;
	return 1;
}

// How many columns a combo's pictures use inside its one tile: 2 pieces side by side, 3-4 as 2x2, 5-9 as 3x3.
// The page and the PNG both use this.
function ComboGridColumns(Count) {
	return Math.ceil(Math.sqrt(Count));
}

// How wide a run of pictures is: Count pictures of Size, with the combo gap between them. The page's CSS uses the
// same rule (.Tile width), and the PNG calls this, so they agree.
function EntryWidth(Count, Size) {
	return Count * Size + (Count - 1) * PageSizes.ComboGap;
}

// --old: Role columns used to widen with how full they were, which made tiles and columns resize as entries were
// added, which was inconsistent and unpredictable (2026-12-13). Every Role column is now the same width.
// A Role's column width follows how full its busiest row is, counted in tiles.
function RoleWeights(Table) {
	return RolesOf(Table).map((Role) => {
		let Most = 0;
		for (const Row of RowsOf(Table)) {
			const Units = GetCellEntries(MakeCellId(Table.Key, Row.Key, Role.Key)).reduce((Sum, Entry) => Sum + EntryUnits(Entry), 0);
			Most = Math.max(Most, Units);
		}
		return Math.max(PageSizes.TilesPerRoleRow, Most);
	});
}

// ---------- Selection ----------
// Selection.CellId is the box that picker clicks add to. Selection.Index is the entry being edited (or null).
// With an entry selected, picker clicks always add to it (combos are always on).

// --old: Toggle Combo was removed; combos are always on (the author 2026-12-13), so Selection.Combo isn't needed.
// const Selection = { CellId: null, Index: null, Combo: false };
const Selection = { CellId: null, Index: null };
Selection.CellId = FirstCellId();

function FirstCellId() {
	const Table = GetTables()[0];
	return MakeCellId(Table.Key, RowsOf(Table)[0].Key, RolesOf(Table)[0].Key);
}

function GetSelectedEntry() {
	return Selection.Index === null ? null : GetCellEntries(Selection.CellId)[Selection.Index] || null;
}

function SelectCell(CellId) {
	Selection.CellId = CellId;
	Selection.Index = null;
	// --old: combos are always on now (Toggle Combo removed).
	// Selection.Combo = false;
	RenderAll();
}

function SelectEntry(CellId, Index) {
	Selection.CellId = CellId;
	Selection.Index = Index;
	// --old: combos are always on now (Toggle Combo removed).
	// Selection.Combo = GetCellEntries(CellId)[Index].Pieces.length > 1;
	RenderAll();
}

// Every change to the list goes through here: keep it, then redraw.
function CommitChange() {
	SaveStateToStorage();
	RenderAll();
}

function RenderAll() {
	RenderList();
	RenderEntryPanel();
	RenderPicker();
}

// ---------- Small DOM helpers ----------

function El(Tag, ClassName, Text) {
	const Element = document.createElement(Tag);
	if (ClassName) Element.className = ClassName;
	if (Text !== undefined) Element.textContent = Text;
	return Element;
}

// An entry's pictures side by side, every piece the same size, with a red + on each seam.
function MakePiecesStrip(Pieces, OnPieceClick) {
	const Strip = El("div", "PiecesStrip");
	Pieces.forEach((Piece, Index) => {
		const Shown = DescribePiece(Piece);
		const Square = El("div", "PieceSquare " + Shown.Kind + (Index > 0 ? " Joined" : ""));
		Square.title = Shown.Name;
		if (Shown.Image) {
			const Picture = El("img");
			Picture.src = Shown.Image;
			Picture.alt = Shown.Name;
			Picture.draggable = false;
			Square.append(Picture);
		}
		Square.append(El("div", "TileName", Shown.Name));
		if (OnPieceClick) Square.addEventListener("click", () => OnPieceClick(Index));
		Strip.append(Square);
	});
	return Strip;
}

// A combo in the list: its pictures share one tile in an even grid (ComboGridColumns), all the same size,
// with one name band naming every piece. Each small picture is still its own .PieceSquare, so a double-click
// on one removes only that piece.
function MakeComboSquare(Entry) {
	const Pieces = Entry.Pieces;
	const Square = El("div", "ComboSquare");
	const Grid = El("div", "ComboGrid");
	Grid.style.setProperty("--Columns", ComboGridColumns(Pieces.length));
	for (const Piece of Pieces) {
		const Shown = DescribePiece(Piece);
		const Cell = El("div", "PieceSquare " + Shown.Kind);
		Cell.title = Shown.Name;
		if (Shown.Image) {
			const Picture = El("img");
			Picture.src = Shown.Image;
			Picture.alt = Shown.Name;
			Picture.draggable = false;
			Cell.append(Picture);
		}
		Grid.append(Cell);
	}
	Square.append(Grid, El("div", "TileName", EntryName(Entry)));
	return Square;
}

// Names are as big as fits their band (up to NameMaxSize), and are only ever scaled down, never cut short.
function FitNames(Root) {
	for (const Name of Root.querySelectorAll(".TileName, .DockName")) {
		let Size = Name.classList.contains("DockName") ? PageSizes.NameMaxSize - 2 : PageSizes.NameMaxSize;
		Name.style.fontSize = Size + "px";
		while (Name.scrollWidth > Name.clientWidth && Size > 3) {
			Size -= 0.5;
			Name.style.fontSize = Size + "px";
		}
	}
}

// ---------- The list ----------

const ListArea = document.getElementById("ListArea");
const DragKinds = { Piece: "piece:", Entry: "entry:" };
let CurrentDragKind = null; // which kind of drag is under way, since dragover can't read the dragged data
document.addEventListener("dragend", () => { CurrentDragKind = null; });

// ---------- Editing the list's shape: rename, add and remove tables, rows and Roles ----------

// A name that becomes a text box when clicked. Enter or clicking away keeps the new name (an empty one keeps the old),
// Escape cancels. Item is the table, row, Role or combo entry, so the rename lands on it directly.
// Placeholder is for a combo: an unnamed combo shows it greyed in the box, and emptying the box goes back to unnamed.
function MakeEditableName(Item, ClassName, Placeholder) {
	const Text = El("span", ClassName + " EditableName" + (!Item.Name && Placeholder ? " Unnamed" : ""), Item.Name || Placeholder);
	Text.title = "Click to rename";
	Text.addEventListener("click", (Event) => {
		Event.stopPropagation();
		const Input = El("input", "NameInput");
		Input.value = Item.Name || "";
		if (Placeholder) Input.placeholder = Placeholder;
		Input.maxLength = Layout.HeaderMaxLength;
		let Done = false;
		const Finish = (Keep) => {
			if (Done) return;
			Done = true;
			const NewName = Input.value.trim();
			if (Keep && NewName) Item.Name = NewName;
			else if (Keep && Placeholder !== undefined) delete Item.Name;
			CommitChange();
		};
		Input.addEventListener("keydown", (KeyEvent) => {
			if (KeyEvent.key === "Enter") Finish(true);
			if (KeyEvent.key === "Escape") Finish(false);
		});
		Input.addEventListener("blur", () => Finish(true));
		Input.addEventListener("click", (ClickEvent) => ClickEvent.stopPropagation());
		Text.replaceWith(Input);
		// Rows and Roles have a colour: a small palette pops up under the name while it's being renamed.
		if (Item.Color) Input.parentElement.append(MakeColorPalette(Item, Input.parentElement));
		Input.focus();
		Input.select();
	});
	return Text;
}

// Every colour in Layout (the default rows and Roles, then the colours for new ones), each once.
function HeaderPalette() {
	const Colors = [...Layout.Rows, ...Layout.Roles, ...Layout.Tables.flatMap((Table) => Table.Rows || [])].map((Item) => Item.Color);
	return [...new Set([...Colors, ...Layout.NewHeaderColors])];
}

function MakeColorPalette(Item, Cell) {
	const Palette = El("div", "ColorPalette");
	for (const Color of HeaderPalette()) {
		const Swatch = El("button", "ColorSwatch" + (Color === Item.Color ? " Chosen" : ""));
		Swatch.type = "button";
		Swatch.style.background = Color;
		Swatch.title = Color;
		// mousedown, so picking a colour doesn't first take focus from the name box and close the palette.
		Swatch.addEventListener("mousedown", (Event) => {
			Event.preventDefault();
			Item.Color = Color;
			Cell.style.background = Color;
			for (const Other of Palette.children) Other.classList.toggle("Chosen", Other === Swatch);
		});
		Palette.append(Swatch);
	}
	Palette.addEventListener("click", (Event) => Event.stopPropagation());
	return Palette;
}

function MakeRemoveButton(Label, OnRemove) {
	const Button = El("button", "RemoveHeader", "×");
	Button.type = "button";
	Button.title = Label;
	Button.addEventListener("click", (Event) => {
		Event.stopPropagation();
		OnRemove();
	});
	return Button;
}

function MakeAddButton(Text, Label, OnAdd, ExtraClass) {
	const Button = El("button", "AddHeader" + (ExtraClass ? " " + ExtraClass : ""), Text);
	Button.type = "button";
	Button.title = Label;
	Button.addEventListener("click", OnAdd);
	return Button;
}

// Keys are made, never typed, so a rename can't break the entries stored under them, and they never hold "|".
function MakeKey() {
	return "K" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// New rows and Roles take the next colour from Layout.NewHeaderColors in turn.
function NextHeaderColor() {
	const Used = GetTables().reduce((Sum, Table) => Sum + RowsOf(Table).length + RolesOf(Table).length, 0);
	return Layout.NewHeaderColors[Used % Layout.NewHeaderColors.length];
}

function AddRow(Table) {
	RowsOf(Table).push({ Key: MakeKey(), Name: Layout.NewRowName, Color: NextHeaderColor() });
	CommitChange();
}

function AddRole(Table) {
	RolesOf(Table).push({ Key: MakeKey(), Name: Layout.NewRoleName, Color: NextHeaderColor() });
	CommitChange();
}

function AddTable() {
	const Fresh = (List) => List.map((Item) => ({ Key: Item.Key, Name: Item.Name, Color: Item.Color }));
	GetTables().push({ Key: MakeKey(), Name: Layout.NewTable.Name, Rows: Fresh(Layout.Rows), Roles: Fresh(Layout.Roles) });
	CommitChange();
}

// Removing takes the entries inside with it. If there are any, it asks first, like Clear does (the author 2026-12-13).
// A table always keeps at least one row and one Role, and the list at least one table; their × is hidden then.
function ConfirmRemoving(Matches) {
	const Count = Object.entries(TierState.Cells)
		.filter(([CellId, Entries]) => Entries.length > 0 && Matches(CellId.split("|")))
		.reduce((Sum, [, Entries]) => Sum + Entries.length, 0);
	return Count === 0 || confirm(`Removes ${Count} ${Count === 1 ? "entry" : "entries"} inside it. Are you sure?`);
}

function RemoveCells(Matches) {
	for (const CellId of Object.keys(TierState.Cells)) if (Matches(CellId.split("|"))) delete TierState.Cells[CellId];
	if (!DescribeCellSafe(Selection.CellId)) {
		Selection.CellId = FirstCellId();
		Selection.Index = null;
	}
}

function RemoveRow(Table, Row) {
	if (!ConfirmRemoving(([TableKey, RowKey]) => TableKey === Table.Key && RowKey === Row.Key)) return;
	Table.Rows = RowsOf(Table).filter((Each) => Each !== Row);
	RemoveCells(([TableKey, RowKey]) => TableKey === Table.Key && RowKey === Row.Key);
	CommitChange();
}

function RemoveRole(Table, Role) {
	if (!ConfirmRemoving(([TableKey, , RoleKey]) => TableKey === Table.Key && RoleKey === Role.Key)) return;
	Table.Roles = RolesOf(Table).filter((Each) => Each !== Role);
	RemoveCells(([TableKey, , RoleKey]) => TableKey === Table.Key && RoleKey === Role.Key);
	CommitChange();
}

function RemoveTable(Table) {
	if (!ConfirmRemoving(([TableKey]) => TableKey === Table.Key)) return;
	TierState.Tables = GetTables().filter((Each) => Each !== Table);
	RemoveCells(([TableKey]) => TableKey === Table.Key);
	CommitChange();
}

// Whether a cell id still points at a table, row and Role in the list's shape.
function DescribeCellSafe(CellId) {
	const [TableKey, RowKey, RoleKey] = CellId.split("|");
	const Table = GetTables().find((Each) => Each.Key === TableKey);
	return Boolean(Table && RowsOf(Table).some((Each) => Each.Key === RowKey) && RolesOf(Table).some((Each) => Each.Key === RoleKey));
}

function RenderList() {
	const ScrollTop = ListArea.scrollTop;
	ListArea.replaceChildren();
	const Tables = GetTables();
	for (const Table of Tables) {
		const Section = El("section");
		const Title = El("h2", "TableName");
		Title.append(MakeEditableName(Table, "TableNameText"));
		if (Tables.length > 1) Title.append(MakeRemoveButton("Remove this table", () => RemoveTable(Table)));
		Section.append(Title);

		const Grid = El("div", "RoleGrid");
		// Label column, one column per Role, then a narrow column holding the "+" that adds a Role.
		// Every Role column the same width, so nothing resizes as entries are added.
		Grid.style.gridTemplateColumns = `${PageSizes.RowLabelWidth}px repeat(${RolesOf(Table).length}, minmax(${PageSizes.RoleMinWidth}px, 1fr)) ${PageSizes.AddRoleWidth}px`;

		Grid.append(El("div"));
		for (const Role of RolesOf(Table)) {
			const Head = El("div", "RoleHead HeaderCell");
			Head.style.background = Role.Color;
			Head.append(MakeEditableName(Role, "HeaderText"));
			if (RolesOf(Table).length > 1) Head.append(MakeRemoveButton("Remove this Role", () => RemoveRole(Table, Role)));
			Grid.append(Head);
		}
		// "+" right of the last Role header adds a Role.
		Grid.append(MakeAddButton("+", "Add a Role", () => AddRole(Table), "AddRole"));

		for (const Row of RowsOf(Table)) {
			const Label = El("div", "TierLabel HeaderCell");
			Label.style.background = Row.Color;
			Label.append(MakeEditableName(Row, "HeaderText"));
			if (RowsOf(Table).length > 1) Label.append(MakeRemoveButton("Remove this row", () => RemoveRow(Table, Row)));
			Grid.append(Label);
			for (const Role of RolesOf(Table)) Grid.append(MakeRoleBox(MakeCellId(Table.Key, Row.Key, Role.Key), Role));
			Grid.append(El("div"));
		}
		// "+ Row" under the last row label adds a row.
		Grid.append(MakeAddButton("+ Row", "Add a row", () => AddRow(Table), "AddRow"));
		Section.append(Grid);
		ListArea.append(Section);
	}
	ListArea.append(MakeAddButton("+ Add table", "Add a table", AddTable, "AddTableButton"));
	FitTileSize();
	FitNames(ListArea);
	// --old: combos no longer wrap (squeezed into one tile).
	// MarkWrappedPieces(ListArea);
	ListArea.scrollTop = ScrollTop;
}

// The view filter at the top: show every entry, or only entries with a tower in them, or only with a perk.
// It only changes what the page shows; Role widths, the PNG and the saved list always use every entry.
// An uploaded picture's kind isn't known, so entries with one show under every filter.
const ListFilters = [
	{ Key: "All", Name: "Combined View" },
	{ Key: "Tower", Name: "Tower Only View" },
	{ Key: "Perk", Name: "Perks Only View" },
];
const ListView = { Filter: "All" };

function EntryPassesFilter(Entry) {
	if (ListView.Filter === "All") return true;
	return Entry.Pieces.some((Piece) => {
		const Kind = DescribePiece(Piece).Kind;
		return Kind === ListView.Filter || Kind === "Custom";
	});
}

const ListFilterHolder = document.getElementById("ListFilter");
function RenderListFilter() {
	ListFilterHolder.replaceChildren(...ListFilters.map((Filter) => {
		const Button = El("button", "DockTab" + (Filter.Key === ListView.Filter ? " Active" : ""), Filter.Name);
		Button.type = "button";
		Button.addEventListener("click", () => {
			ListView.Filter = Filter.Key;
			RenderListFilter();
			RenderList();
		});
		return Button;
	}));
}

function MakeRoleBox(CellId, Role) {
	const Box = El("div", "RoleBox" + (CellId === Selection.CellId && Selection.Index === null ? " Target" : ""));
	Box.style.setProperty("--Role", Role.Color);
	Box.dataset.cellId = CellId;
	const Tiles = El("div", "RoleTiles");
	GetCellEntries(CellId).forEach((Entry, Index) => {
		if (EntryPassesFilter(Entry)) Tiles.append(MakeEntryTile(Entry, CellId, Index));
	});
	Box.append(Tiles);

	Box.addEventListener("click", (Event) => {
		if (!Event.target.closest(".Tile")) SelectCell(CellId);
	});
	Box.addEventListener("dragover", (Event) => {
		Event.preventDefault();
		Box.classList.add("DropOver");
		ShowDropZone(Box, Event);
	});
	Box.addEventListener("dragleave", (Event) => {
		if (Box.contains(Event.relatedTarget)) return;
		Box.classList.remove("DropOver");
		ShowDropZone(Box, null);
	});
	Box.addEventListener("drop", (Event) => {
		Event.preventDefault();
		Box.classList.remove("DropOver");
		const Data = Event.dataTransfer.getData("text/plain");
		const OverTile = Event.target.closest(".Tile");
		const Zone = OverTile ? DropZoneAt(OverTile, Event.clientX, Data.startsWith(DragKinds.Piece) ? DragKinds.Piece : DragKinds.Entry) : null;
		if (Zone === "Combine") {
			AddPieceToEntry(CellId, Number(OverTile.dataset.index), JSON.parse(Data.slice(DragKinds.Piece.length)));
			return;
		}
		const OverIndex = OverTile ? Number(OverTile.dataset.index) : null;
		const AtIndex = OverTile ? OverIndex + (Zone === "After" ? 1 : 0) : null;
		HandleDrop(Data, CellId, AtIndex, OverIndex);
	});
	return Box;
}

function MakeEntryTile(Entry, CellId, Index) {
	const IsSelected = CellId === Selection.CellId && Index === Selection.Index;
	const Tile = El("div", "Tile" + (Entry.Pieces.length > 1 ? " Combo" : "") + (IsSelected ? " Selected" : ""));
	Tile.style.setProperty("--Units", EntryUnits(Entry));
	Tile.dataset.index = Index;
	Tile.draggable = true;
	Tile.title = EntryName(Entry) + (Entry.Name ? " (" + ComboName(Entry.Pieces) + ")" : "") + (Entry.Comment ? "\n" + Entry.Comment : "");
	Tile.append(Entry.Pieces.length > 1 ? MakeComboSquare(Entry) : MakePiecesStrip(Entry.Pieces));
	// A renamed single picture shows its own name in the name band.
	if (Entry.Pieces.length === 1 && Entry.Name) Tile.querySelector(".TileName").textContent = Entry.Name;
	if (Entry.Comment) Tile.append(El("div", "TileComment", Entry.Comment));

	// A click selects the entry; a second click on the same picture soon after removes it (see IsSecondClick).
	// In a combo only that picture leaves the combo; a single picture removes the whole entry.
	// Only clicks on the entry's pictures count toward a double-click, not its comment text.
	Tile.addEventListener("click", (Event) => {
		const Square = Event.target.closest(".PieceSquare");
		if (IsSecondClick(CellId, Index, Event, Boolean(Square))) {
			SelectEntry(CellId, Index);
			RemovePieceFromSelected([...Square.parentElement.children].indexOf(Square));
		} else {
			SelectEntry(CellId, Index);
		}
	});
	Tile.addEventListener("dragstart", (Event) => {
		Event.dataTransfer.setData("text/plain", DragKinds.Entry + JSON.stringify({ CellId, Index }));
		CurrentDragKind = DragKinds.Entry;
		Event.dataTransfer.effectAllowed = "move";
		requestAnimationFrame(() => Tile.classList.add("Dragging"));
	});
	Tile.addEventListener("dragend", () => Tile.classList.remove("Dragging"));
	return Tile;
}

// A double-click is timed here rather than by the browser: two clicks on the same entry within
// DoubleClickTime, with the mouse moved less than DoubleClickDistance. The page redraws after the first click,
// which can make the browser's own double-click count miss the second one.
const LastEntryClick = { CellId: null, Index: null, Time: 0, X: 0, Y: 0 };

function IsSecondClick(CellId, Index, Event, OnPicture) {
	if (!OnPicture) {
		LastEntryClick.CellId = null;
		return false;
	}
	const Now = performance.now();
	const IsSecond = LastEntryClick.CellId === CellId && LastEntryClick.Index === Index &&
		Now - LastEntryClick.Time <= PageSizes.DoubleClickTime &&
		Math.hypot(Event.clientX - LastEntryClick.X, Event.clientY - LastEntryClick.Y) <= PageSizes.DoubleClickDistance;
	Object.assign(LastEntryClick, IsSecond
		? { CellId: null, Index: null, Time: 0 }
		: { CellId, Index, Time: Now, X: Event.clientX, Y: Event.clientY });
	return IsSecond;
}

// --old: combos now fit in one tile and never wrap, so nothing needs marking; kept until the squeezed combos settle.
// A combo picture that wrapped to the start of a new line gets its + moved inside the picture,
// so it doesn't stick out past the box's edge.
function MarkWrappedPieces(Root) {
	for (const Strip of Root.querySelectorAll(".PiecesStrip")) {
		let Previous = null;
		for (const Square of Strip.children) {
			Square.classList.toggle("WrapStart", Boolean(Previous) && Square.offsetLeft < Previous.offsetLeft);
			Previous = Square;
		}
	}
}

// Tiles share one size, chosen so the narrowest Role box holds TilesPerRoleRow across.
function FitTileSize() {
	const Boxes = [...ListArea.querySelectorAll(".RoleTiles")];
	if (Boxes.length === 0) return;
	const Narrowest = Math.min(...Boxes.map((Box) => Box.clientWidth));
	const Across = PageSizes.TilesPerRoleRow;
	const Size = Math.floor((Narrowest - PageSizes.EntryGap * (Across - 1)) / Across);
	document.documentElement.style.setProperty("--Tile", Size + "px");
}

window.addEventListener("resize", () => {
	FitTileSize();
	FitNames(ListArea);
	// --old: combos no longer wrap (squeezed into one tile).
	// MarkWrappedPieces(ListArea);
});

// Where on an entry a drop lands, measured across the whole entry (all its pictures together).
// A tower or perk from the picker: the middle ComboDropZone of the entry joins it as a combo; the outer parts put a
// new entry before (left) or after (right) it. An entry being moved: left half before, right half after.
function DropZoneAt(Tile, ClientX, DragKind) {
	const Box = Tile.getBoundingClientRect();
	const Across = (ClientX - Box.left) / Box.width;
	if (DragKind === DragKinds.Piece) {
		const Edge = (1 - PageSizes.ComboDropZone) / 2;
		if (Across < Edge) return "Before";
		if (Across > 1 - Edge) return "After";
		return "Combine";
	}
	return Across < 0.5 ? "Before" : "After";
}

// While dragging, the entry under the pointer shows what a drop there would do:
// a white outline for a combo, a bar on its left or right edge for before / after.
function ShowDropZone(Box, Event) {
	const OverTile = Event ? Event.target.closest(".Tile") : null;
	const Zone = OverTile && CurrentDragKind ? DropZoneAt(OverTile, Event.clientX, CurrentDragKind) : null;
	for (const Tile of Box.querySelectorAll(".Tile")) {
		Tile.classList.toggle("ComboOver", Tile === OverTile && Zone === "Combine");
		Tile.classList.toggle("InsertBefore", Tile === OverTile && Zone === "Before");
		Tile.classList.toggle("InsertAfter", Tile === OverTile && Zone === "After");
	}
}

// A drop is either a picker picture (a new entry) or an entry being moved. AtIndex null means the end of the box.
// OverIndex is the entry the drop landed on, if any.
function HandleDrop(Data, ToCellId, AtIndex, OverIndex) {
	const ToEntries = GetCellEntries(ToCellId);
	if (Data.startsWith(DragKinds.Piece)) {
		const Entry = { Pieces: [JSON.parse(Data.slice(DragKinds.Piece.length))], Comment: "" };
		ToEntries.splice(AtIndex === null ? ToEntries.length : AtIndex, 0, Entry);
		Selection.CellId = ToCellId;
		Selection.Index = null;
		// --old: combos are always on now (Toggle Combo removed).
		// Selection.Combo = false;
	} else if (Data.startsWith(DragKinds.Entry)) {
		const From = JSON.parse(Data.slice(DragKinds.Entry.length));
		// Dropping an entry on its neighbour's near half would leave it where it was; swap the two instead.
		const InPlace = From.CellId === ToCellId && AtIndex !== null && (AtIndex === From.Index || AtIndex === From.Index + 1);
		if (InPlace && OverIndex !== null && OverIndex !== From.Index) {
			[ToEntries[From.Index], ToEntries[OverIndex]] = [ToEntries[OverIndex], ToEntries[From.Index]];
			Selection.CellId = ToCellId;
			Selection.Index = OverIndex;
			CommitChange();
			return;
		}
		const [Entry] = GetCellEntries(From.CellId).splice(From.Index, 1);
		if (!Entry) return;
		let InsertAt = AtIndex === null ? ToEntries.length : AtIndex;
		if (From.CellId === ToCellId && AtIndex !== null && From.Index < AtIndex) InsertAt -= 1;
		ToEntries.splice(InsertAt, 0, Entry);
		Selection.CellId = ToCellId;
		Selection.Index = InsertAt;
		// --old: combos are always on now (Toggle Combo removed).
		// Selection.Combo = Entry.Pieces.length > 1;
	} else {
		return;
	}
	CommitChange();
}

// ---------- Sidebar: the selected entry, or where new entries go ----------

const EntryPanel = document.getElementById("EntryPanel");

function MakeWhereLine(CellId, Prefix) {
	const Where = DescribeCell(CellId);
	const Line = El("div", "EntryWhere");
	const Swatch = El("span", "Swatch");
	Swatch.style.background = Where.Color;
	Line.append(Swatch, (Prefix || "") + Where.Text);
	return Line;
}

function RenderEntryPanel() {
	EntryPanel.replaceChildren();
	const Entry = GetSelectedEntry();
	if (!Entry) {
		EntryPanel.append(
			MakeWhereLine(Selection.CellId),
			El("p", "PanelHint", "Drag or click a Tower/Perk to add it to this section. Double click to quick-remove."));
		return;
	}

	const Head = El("div", "EntryHead");
	const Names = El("div", "EntryNames");
	// Any entry can be renamed; an unnamed one shows its default name greyed in the box.
	const NameLine = El("div", "EntryName");
	NameLine.append(MakeEditableName(Entry, "ComboNameText", DefaultEntryName(Entry)));
	Names.append(NameLine, El("div", "ComboHint", "Click or drag a Tower/Perk onto this to add it to the combo."));
	Head.append(MakePiecesStrip(Entry.Pieces, RemovePieceFromSelected), Names);

	// --old: Toggle Combo was removed; combos are always on (the author 2026-12-13).
	// const Combo = El("button", "ComboSwitch" + (Selection.Combo ? " On" : ""));
	// Combo.type = "button";
	// Combo.append(El("span", "Track"), El("span", "", "Toggle Combo"), El("span", "ComboHint", "ie: for Perk Combinations & stuff"));
	// Combo.addEventListener("click", ToggleCombo);

	const Comment = El("textarea", "EntryComment");
	Comment.rows = 3;
	Comment.maxLength = Layout.Entry.CommentMaxLength;
	Comment.placeholder = "Comment, e.g. Boss killer";
	Comment.value = Entry.Comment || "";
	const Count = El("div", "CommentCount", `${Comment.value.length}/${Layout.Entry.CommentMaxLength}`);
	Comment.addEventListener("input", () => {
		Entry.Comment = Comment.value;
		Count.textContent = `${Comment.value.length}/${Layout.Entry.CommentMaxLength}`;
		SaveStateToStorage();
		RenderList();
	});
	Comment.addEventListener("keydown", (Event) => {
		if (Event.key === "Enter") {
			Event.preventDefault();
			SelectCell(Selection.CellId);
		}
	});

	const Buttons = El("div", "EntryButtons");
	const Delete = El("button", "Danger", "Remove");
	Delete.type = "button";
	Delete.addEventListener("click", DeleteSelectedEntry);
	const Done = El("button", "", "Done");
	Done.type = "button";
	Done.addEventListener("click", () => SelectCell(Selection.CellId));
	Buttons.append(Delete, El("span", "Spacer"), Done);

	EntryPanel.append(MakeWhereLine(Selection.CellId), Head, Comment, Count, Buttons);
	FitNames(EntryPanel);
	// --old: combos no longer wrap (squeezed into one tile).
	// MarkWrappedPieces(EntryPanel);
}

// --old: Toggle Combo was removed; combos are always on (the author 2026-12-13).
// // Turning Combo off keeps only the first piece.
// function ToggleCombo() {
// 	const Entry = GetSelectedEntry();
// 	Selection.Combo = !Selection.Combo;
// 	if (!Selection.Combo && Entry) Entry.Pieces = Entry.Pieces.slice(0, 1);
// 	CommitChange();
// }

// Clicking a piece in the editor removes it; removing the last one removes the entry.
function RemovePieceFromSelected(PieceIndex) {
	const Entry = GetSelectedEntry();
	Entry.Pieces.splice(PieceIndex, 1);
	if (Entry.Pieces.length === 0) {
		DeleteSelectedEntry();
		return;
	}
	CommitChange();
}

function DeleteSelectedEntry() {
	GetCellEntries(Selection.CellId).splice(Selection.Index, 1);
	Selection.Index = null;
	// --old: combos are always on now (Toggle Combo removed).
	// Selection.Combo = false;
	CommitChange();
}

// A picker click: with an entry selected, the piece joins it as a combo; otherwise it's a new entry in the target box.
function AddPiece(Piece) {
	if (GetSelectedEntry()) AddPieceToEntry(Selection.CellId, Selection.Index, Piece);
	else {
		GetCellEntries(Selection.CellId).push({ Pieces: [Piece], Comment: "" });
		CommitChange();
	}
	// --old: Toggle Combo was removed; combos are always on (the author 2026-12-13).
	// if (Entry && Selection.Combo) Entry.Pieces.push(Piece);
	// else if (Entry) Entry.Pieces = [Piece];
}

// The one place a piece joins an existing entry (picker click on a selected entry, or a drop onto its picture).
// The entry is selected afterwards so its editor shows the new combo.
function AddPieceToEntry(CellId, Index, Piece) {
	GetCellEntries(CellId)[Index].Pieces.push(Piece);
	Selection.CellId = CellId;
	Selection.Index = Index;
	CommitChange();
}

document.addEventListener("keydown", (Event) => {
	if (Event.target.closest("input, textarea")) return;
	if (Event.key === "Escape" && Selection.Index !== null) SelectCell(Selection.CellId);
	if ((Event.key === "Delete" || Event.key === "Backspace") && GetSelectedEntry()) DeleteSelectedEntry();
});

// ---------- Picker ----------
// Sorted by the library's own categories (Shop Towers, Token Towers..., Alter / Basic / Slot Perks), with a
// jump bar for those categories. "Used" shows only what's already in the list.

const PickerList = document.getElementById("PickerList");
const PickerSearch = document.getElementById("PickerSearch");
const KindTabs = document.getElementById("KindTabs");
const JumpBar = document.getElementById("JumpBar");
const PickerView = { Tab: "Tower" };
const PickerTabs = [{ Key: "Tower", Name: "Towers" }, { Key: "Perk", Name: "Perks" }, { Key: "Used", Name: "Used" }];

function RenderPicker() {
	const Uses = CountUses();
	const Search = PickerSearch.value.trim().toLowerCase();

	KindTabs.replaceChildren(...PickerTabs.map((Tab) => {
		const Button = El("button", "DockTab" + (Tab.Key === PickerView.Tab ? " Active" : ""), Tab.Name);
		Button.type = "button";
		Button.addEventListener("click", () => {
			PickerView.Tab = Tab.Key;
			PickerList.scrollTop = 0;
			RenderPicker();
		});
		return Button;
	}));

	// While searching, towers and perks are both shown whichever tab is picked ("Used" still shows only used ones).
	const Shown = Library.filter((Item) => {
		if (PickerView.Tab === "Used" && !Uses[Item.Key]) return false;
		if (Search === "") return PickerView.Tab === "Used" || Item.Kind === PickerView.Tab;
		return Item.Name.toLowerCase().includes(Search);
	});
	const Groups = new Map();
	for (const Item of Shown) {
		if (!Groups.has(Item.Group)) Groups.set(Item.Group, []);
		Groups.get(Item.Group).push(Item);
	}

	JumpBar.replaceChildren();
	const ScrollTop = PickerList.scrollTop;
	PickerList.replaceChildren();
	for (const [GroupName, Items] of Groups) {
		const Section = El("section", "DockSection");
		const Header = El("div", "DockSectionHeader");
		Header.append(El("span", "", GroupName), El("span", "DockSectionCount", "(" + Items.length + ")"));
		const Tiles = El("div", "DockTiles");
		for (const Item of Items) Tiles.append(MakePickerTile(Item, Uses[Item.Key]));
		Section.append(Header, Tiles);
		PickerList.append(Section);

		const Jump = El("button", "Jump");
		Jump.type = "button";
		Jump.append(El("span", "", GroupName.replace(/ (Towers|Perks)$/, "")), El("span", "JumpCount", String(Items.length)));
		Jump.addEventListener("click", () => PickerList.scrollTo({ top: Section.offsetTop - PickerList.offsetTop, behavior: "smooth" }));
		JumpBar.append(Jump);
	}
	if (Groups.size === 0) PickerList.append(El("p", "DockEmpty", PickerView.Tab === "Used" ? "Nothing in the list yet." : "Nothing matches. You can upload your own image."));
	PickerList.scrollTop = ScrollTop;
	FitNames(PickerList);
}

function MakePickerTile(Item, UseCount) {
	const Tile = El("div", "DockTile" + (UseCount ? " Used" : ""));
	Tile.title = Item.Name;
	Tile.draggable = true;
	const Picture = El("img");
	Picture.src = Item.Image;
	Picture.alt = Item.Name;
	Tile.append(Picture, El("span", "DockName", Item.Name));
	if (UseCount) Tile.append(El("span", "UseCount", "×" + UseCount));
	Tile.addEventListener("click", () => AddPiece({ Key: Item.Key }));
	Tile.addEventListener("dragstart", (Event) => {
		Event.dataTransfer.setData("text/plain", DragKinds.Piece + JSON.stringify({ Key: Item.Key }));
		CurrentDragKind = DragKinds.Piece;
		Event.dataTransfer.effectAllowed = "copy";
	});
	return Tile;
}

PickerSearch.addEventListener("input", () => {
	PickerList.scrollTop = 0;
	RenderPicker();
});

// Uploaded pictures are shrunk before they're kept, so a list with several still fits in the browser's storage.
function ReadCustomImage(File) {
	return new Promise((Resolve, Reject) => {
		const Reader = new FileReader();
		Reader.onerror = Reject;
		Reader.onload = () => {
			const Picture = new Image();
			Picture.onerror = Reject;
			Picture.onload = () => {
				const MaxSize = Layout.Entry.CustomImageSize;
				const Scale = Math.min(1, MaxSize / Math.max(Picture.width, Picture.height));
				const Canvas = document.createElement("canvas");
				Canvas.width = Math.max(1, Math.round(Picture.width * Scale));
				Canvas.height = Math.max(1, Math.round(Picture.height * Scale));
				Canvas.getContext("2d").drawImage(Picture, 0, 0, Canvas.width, Canvas.height);
				Resolve(Canvas.toDataURL("image/png"));
			};
			Picture.src = Reader.result;
		};
		Reader.readAsDataURL(File);
	});
}

document.getElementById("CustomImageInput").addEventListener("change", async (Event) => {
	const File = Event.target.files[0];
	Event.target.value = "";
	if (!File) return;
	try {
		const PictureData = await ReadCustomImage(File);
		const DefaultName = File.name.replace(/\.[^.]+$/, "");
		const Name = (prompt("Name for this image:", DefaultName) || DefaultName).trim();
		AddPiece({ Name, Image: PictureData });
	} catch {
		alert("That file couldn't be read as an image.");
	}
});

// ---------- Title, save file, load file, clear ----------

const ListTitle = document.getElementById("ListTitle");
const ListDescription = document.getElementById("ListDescription");
ListDescription.placeholder = Layout.DescriptionPlaceholder;
ListDescription.maxLength = Layout.DescriptionMaxLength;

function ShowTitle() {
	ListTitle.value = TierState.Title || "";
	ListDescription.value = TierState.Description || "";
	document.title = TierState.Title || Layout.Title;
}

ListDescription.addEventListener("input", () => {
	TierState.Description = ListDescription.value;
	SaveStateToStorage();
});

ListTitle.addEventListener("input", () => {
	TierState.Title = ListTitle.value;
	document.title = TierState.Title || Layout.Title;
	SaveStateToStorage();
});

function MakeSafeFileName() {
	return (TierState.Title || Layout.Title).replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_") || "TierList";
}

function DownloadBlob(Blob, FileName) {
	const Link = document.createElement("a");
	Link.href = URL.createObjectURL(Blob);
	Link.download = FileName;
	Link.click();
	setTimeout(() => URL.revokeObjectURL(Link.href), 1000);
}

document.getElementById("SaveFileButton").addEventListener("click", () => {
	const SaveFile = { Format: SaveFileFormat, Version: 1, ...TierState };
	DownloadBlob(new Blob([JSON.stringify(SaveFile)], { type: "application/json" }), MakeSafeFileName() + ".json");
});

const LoadFileInput = document.getElementById("LoadFileInput");
document.getElementById("LoadFileButton").addEventListener("click", () => LoadFileInput.click());
LoadFileInput.addEventListener("change", async () => {
	const File = LoadFileInput.files[0];
	LoadFileInput.value = "";
	if (!File) return;
	try {
		const Loaded = JSON.parse(await File.text());
		if (Loaded.Format !== SaveFileFormat || !IsValidState(Loaded)) throw new Error("not a tier list file");
		if (!confirm("Replace the list on screen with this file?")) return;
		TierState = CleanState(Loaded);
		Selection.CellId = FirstCellId();
		Selection.Index = null;
		ShowTitle();
		CommitChange();
	} catch {
		alert("That isn't a tier list save file.");
	}
});

document.getElementById("ClearButton").addEventListener("click", () => {
	if (!confirm("Clears every image you put in. Are you sure?")) return;
	TierState = MakeEmptyState();
	Selection.CellId = FirstCellId();
	Selection.Index = null;
	ShowTitle();
	CommitChange();
});

// ---------- PNG download ----------
// Draws the list the same way the page does: rows by quality, weighted Role columns, tinted boxes,
// pieces side by side with a + on each seam, names scaled to fit, comments in full.

function MixHex(Color, Base, Percent) {
	const Parse = (Hex) => [1, 3, 5].map((At) => parseInt(Hex.slice(At, At + 2), 16));
	const [A, B] = [Parse(Color), Parse(Base)];
	return "rgb(" + A.map((Value, Index) => Math.round(Value * Percent / 100 + B[Index] * (1 - Percent / 100))).join(",") + ")";
}

function HexWithAlpha(Hex, Percent) {
	return Hex + Math.round(Percent / 100 * 255).toString(16).padStart(2, "0");
}

function LoadPicture(Source) {
	return new Promise((Resolve) => {
		const Picture = new Image();
		Picture.onload = () => Resolve(Picture);
		Picture.onerror = () => Resolve(null);
		Picture.src = Source;
	});
}

async function LoadAllPicturesInList() {
	const Sources = new Set();
	for (const Entries of Object.values(TierState.Cells)) {
		for (const Entry of Entries) for (const Piece of Entry.Pieces) {
			const Shown = DescribePiece(Piece);
			if (Shown.Image) Sources.add(Shown.Image);
		}
	}
	const Pictures = new Map();
	await Promise.all([...Sources].map(async (Source) => Pictures.set(Source, await LoadPicture(Source))));
	return Pictures;
}

// Wraps text where each line can have its own width (a comment beside a picture is narrower, then full width).
function WrapWords(Context, Text, WidthOfLine) {
	const Lines = [];
	let Line = "";
	const Words = Text.split(/\s+/).filter(Boolean);
	for (let Index = 0; Index < Words.length; Index++) {
		const Width = WidthOfLine(Lines.length);
		const Tried = Line ? Line + " " + Words[Index] : Words[Index];
		if (Context.measureText(Tried).width <= Width || !Line) {
			Line = Tried;
			// A single word wider than its line is split by letters.
			while (Context.measureText(Line).width > WidthOfLine(Lines.length) && Line.length > 1) {
				let Cut = Line.length - 1;
				while (Cut > 1 && Context.measureText(Line.slice(0, Cut)).width > WidthOfLine(Lines.length)) Cut -= 1;
				Lines.push(Line.slice(0, Cut));
				Line = Line.slice(Cut);
			}
		} else {
			Lines.push(Line);
			Line = "";
			Index -= 1;
		}
	}
	if (Line) Lines.push(Line);
	return Lines;
}

// Every Role column gets the same width: an equal share of the PNG's width, but never narrower than
// TilesPerRoleRow tiles (then the PNG grows wider instead).
function PngRoleWidths(Table) {
	const Weights = RolesOf(Table).map(() => 1);
	const Available = Png.Width - Png.Padding * 2 - Png.RowLabelWidth - Png.GridGap * Weights.length;
	const MinWidth = PageSizes.TilesPerRoleRow * Png.Tile + (PageSizes.TilesPerRoleRow - 1) * PageSizes.EntryGap + Png.BoxPadding * 2;
	const Widths = Weights.map(() => 0);
	const Fixed = new Set();
	for (let Pass = 0; Pass < Weights.length; Pass++) {
		const FreeWeight = Weights.reduce((Sum, Weight, Index) => Sum + (Fixed.has(Index) ? 0 : Weight), 0);
		const FreeWidth = Available - Fixed.size * MinWidth;
		let Changed = false;
		Weights.forEach((Weight, Index) => {
			if (Fixed.has(Index)) return;
			Widths[Index] = FreeWidth * Weight / FreeWeight;
			if (Widths[Index] < MinWidth) {
				Widths[Index] = MinWidth;
				Fixed.add(Index);
				Changed = true;
			}
		});
		if (!Changed) break;
	}
	return Widths.map(Math.floor);
}

// Where each entry sits in one box, and how tall the box's content is.
function MeasureBox(Context, Entries, InnerWidth) {
	Context.font = Png.CommentFont;
	// Same rule as the page: past the box's width, an entry's pictures wrap onto another line.
	const PiecesPerLine = Math.max(1, Math.floor((InnerWidth + PageSizes.ComboGap) / (Png.Tile + PageSizes.ComboGap)));
	const Placed = Entries.map((Entry) => {
		const Across = Math.min(EntryUnits(Entry), PiecesPerLine);
		const PieceLines = Math.ceil(EntryUnits(Entry) / PiecesPerLine);
		const Width = EntryWidth(Across, Png.Tile);
		const PiecesHeight = EntryWidth(PieceLines, Png.Tile);
		const Lines = Entry.Comment ? WrapWords(Context, Entry.Comment, () => Width) : [];
		const Height = PiecesHeight + (Lines.length ? 3 + Lines.length * Png.CommentLineHeight : 0);
		return { Entry, Width, Height, Lines, PiecesPerLine, PiecesHeight, X: 0, Y: 0 };
	});
	// Same fixed grid as the page: TilesPerRoleRow entries per line, each line as tall as its tallest entry.
	const Across = PageSizes.TilesPerRoleRow;
	let Y = 0;
	for (let Start = 0; Start < Placed.length; Start += Across) {
		const Line = Placed.slice(Start, Start + Across);
		Line.forEach((Item, Index) => {
			Item.X = Index * (Png.Tile + PageSizes.EntryGap);
			Item.Y = Y;
		});
		Y += Math.max(...Line.map((Item) => Item.Height)) + PageSizes.EntryGap;
	}
	return { Placed, Height: Math.max(Png.Tile, Y - (Placed.length ? PageSizes.EntryGap : 0)) };
}

function DrawRoundRect(Context, X, Y, Width, Height, Radius) {
	Context.beginPath();
	Context.roundRect(X, Y, Width, Height, Radius);
}

function DrawPicture(Context, Shown, Pictures, X, Y, Size, Radius) {
	Context.save();
	DrawRoundRect(Context, X, Y, Size, Size, Radius);
	Context.fillStyle = PageSizes.TileBackground;
	Context.fill();
	Context.clip();
	const Picture = Shown.Image ? Pictures.get(Shown.Image) : null;
	if (Picture) {
		const Scale = Math.min(Size / Picture.width, Size / Picture.height);
		Context.drawImage(Picture, X + (Size - Picture.width * Scale) / 2, Y + (Size - Picture.height * Scale) / 2, Picture.width * Scale, Picture.height * Scale);
	}
	Context.restore();
}

// A tile's name band; the name is only ever scaled down to fit, never cut.
function DrawNameBand(Context, Name, X, Y, Size) {
	Context.save();
	DrawRoundRect(Context, X, Y, Size, Size, 6);
	Context.clip();
	Context.fillStyle = "rgba(0,0,0,0.7)";
	Context.fillRect(X, Y + Size - Png.NameBand, Size, Png.NameBand);
	let FontSize = Png.NameMaxSize;
	Context.font = `bold ${FontSize}px Segoe UI, Arial, sans-serif`;
	while (Context.measureText(Name).width > Size - 6 && FontSize > 3) {
		FontSize -= 0.5;
		Context.font = `bold ${FontSize}px Segoe UI, Arial, sans-serif`;
	}
	Context.fillStyle = Png.LightTextColor;
	Context.textAlign = "center";
	Context.textBaseline = "middle";
	Context.fillText(Name, X + Size / 2, Y + Size - Png.NameBand / 2 + 1);
	Context.restore();
}

function DrawPiece(Context, Piece, Pictures, X, Y, Name) {
	const Shown = DescribePiece(Piece);
	DrawPicture(Context, Shown, Pictures, X, Y, Png.Tile, 6);
	DrawNameBand(Context, Name || Shown.Name, X, Y, Png.Tile);
}

// A combo's pictures in one tile, the same grid as the page (ComboGridColumns, ComboGap).
function DrawComboSquare(Context, Entry, Pictures, X, Y) {
	const Pieces = Entry.Pieces;
	const Size = Png.Tile;
	const Gap = PageSizes.ComboGap;
	const Columns = ComboGridColumns(Pieces.length);
	const Rows = Math.ceil(Pieces.length / Columns);
	const Cell = (Size - (Columns - 1) * Gap) / Columns;
	const Top = Y + (Size - (Rows * Cell + (Rows - 1) * Gap)) / 2;
	DrawRoundRect(Context, X, Y, Size, Size, 6);
	Context.fillStyle = PageSizes.ComboBacking;
	Context.fill();
	Pieces.forEach((Piece, Index) => {
		DrawPicture(Context, DescribePiece(Piece), Pictures, X + (Index % Columns) * (Cell + Gap), Top + Math.floor(Index / Columns) * (Cell + Gap), Cell, 3);
	});
	DrawNameBand(Context, EntryName(Entry), X, Y, Size);
}

// --old: the PNG drew a + between full-size combo pictures; combos are now squeezed into one tile without it.
// function DrawPlus(Context, X, Y) {
// 	Context.beginPath();
// 	Context.arc(X, Y, 9, 0, Math.PI * 2);
// 	Context.fillStyle = Png.PlusColor;
// 	Context.fill();
// 	Context.fillStyle = "#fff";
// 	Context.font = "bold 14px Segoe UI, Arial, sans-serif";
// 	Context.textAlign = "center";
// 	Context.textBaseline = "middle";
// 	Context.fillText("+", X, Y + 1);
// }

function DrawEntry(Context, Item, Pictures, OriginX, OriginY) {
	const Pieces = Item.Entry.Pieces;
	if (Pieces.length > 1) DrawComboSquare(Context, Item.Entry, Pictures, OriginX, OriginY);
	else DrawPiece(Context, Pieces[0], Pictures, OriginX, OriginY, EntryName(Item.Entry));
	Context.font = Png.CommentFont;
	Context.fillStyle = Png.CommentColor;
	Context.textAlign = "left";
	Context.textBaseline = "top";
	Item.Lines.forEach((Line, Index) => Context.fillText(Line, OriginX, OriginY + Item.PiecesHeight + 3 + Index * Png.CommentLineHeight));
}

// Draws the list into a PNG at Scale times the layout size and resolves with the PNG file (a Blob), or null if the
// browser blocks it (a page opened straight from a file).
async function RenderPng(Scale) {
	const Pictures = await LoadAllPicturesInList();
	const Canvas = document.createElement("canvas");
	const Context = Canvas.getContext("2d");

	// Measure every table first so the canvas can be sized.
	const Tables = GetTables().map((Table) => {
		const Widths = PngRoleWidths(Table);
		const Rows = RowsOf(Table).map((Row) => {
			const Boxes = RolesOf(Table).map((Role, Index) =>
				MeasureBox(Context, GetCellEntries(MakeCellId(Table.Key, Row.Key, Role.Key)), Widths[Index] - Png.BoxPadding * 2));
			return { Row, Boxes, Height: Math.max(...Boxes.map((Box) => Box.Height)) + Png.BoxPadding * 2 };
		});
		const Height = Png.TableTitleHeight + Png.HeaderHeight + Png.GridGap + Rows.reduce((Sum, Row) => Sum + Row.Height + Png.GridGap, 0);
		return { Table, Widths, Rows, Height };
	});

	// The list's description, if any, sits under the title, wrapped to the PNG's width.
	Context.font = Png.DescriptionFont;
	const DescriptionLines = TierState.Description ? WrapWords(Context, TierState.Description, () => Png.Width - Png.Padding * 2) : [];
	const DescriptionHeight = DescriptionLines.length * Png.DescriptionLineHeight + (DescriptionLines.length ? 8 : 0);

	// The PNG is Png.Width wide, or wider when a table has more Roles than fit at their minimum width,
	// so nothing is cut off.
	const LayoutWidth = Math.max(Png.Width, ...Tables.map((Each) =>
		Png.Padding * 2 + Png.RowLabelWidth + Each.Widths.reduce((Sum, Width) => Sum + Width + Png.GridGap, 0)));
	const LayoutHeight = Png.Padding * 2 + Png.TitleHeight + DescriptionHeight + Tables.reduce((Sum, Table) => Sum + Table.Height, 0) + Png.GapBetweenTables * (Tables.length - 1);
	// Drawn at Scale times the layout size, so text and pictures stay sharp when the PNG is zoomed into.
	Canvas.width = Math.round(LayoutWidth * Scale);
	Canvas.height = Math.round(LayoutHeight * Scale);
	Context.setTransform(Scale, 0, 0, Scale, 0, 0);
	Context.imageSmoothingQuality = "high";
	Context.fillStyle = Png.Background;
	Context.fillRect(0, 0, LayoutWidth, LayoutHeight);
	Context.textAlign = "left";
	Context.textBaseline = "alphabetic";
	Context.font = Png.TitleFont;
	Context.fillStyle = Png.LightTextColor;
	Context.fillText(TierState.Title || Layout.Title, Png.Padding, Png.Padding + 30);
	Context.font = Png.DescriptionFont;
	Context.fillStyle = Png.MutedTextColor;
	Context.textBaseline = "top";
	DescriptionLines.forEach((Line, Index) => Context.fillText(Line, Png.Padding, Png.Padding + Png.TitleHeight + Index * Png.DescriptionLineHeight));

	let Top = Png.Padding + Png.TitleHeight + DescriptionHeight;
	for (const { Table, Widths, Rows, Height } of Tables) {
		Context.font = Png.TableTitleFont;
		Context.fillStyle = Png.LightTextColor;
		Context.textAlign = "left";
		Context.textBaseline = "alphabetic";
		Context.fillText(Table.Name, Png.Padding, Top + 18);
		let Y = Top + Png.TableTitleHeight;
		const ColumnX = [];
		let X = Png.Padding + Png.RowLabelWidth + Png.GridGap;
		for (const Width of Widths) {
			ColumnX.push(X);
			X += Width + Png.GridGap;
		}

		RolesOf(Table).forEach((Role, Index) => {
			DrawRoundRect(Context, ColumnX[Index], Y, Widths[Index], Png.HeaderHeight, 7);
			Context.fillStyle = Role.Color;
			Context.fill();
			Context.font = Png.HeaderFont;
			Context.fillStyle = Png.TextColor;
			Context.textAlign = "center";
			Context.textBaseline = "middle";
			Context.fillText(Role.Name, ColumnX[Index] + Widths[Index] / 2, Y + Png.HeaderHeight / 2 + 1);
		});
		Y += Png.HeaderHeight + Png.GridGap;

		for (const { Row, Boxes, Height: RowHeight } of Rows) {
			DrawRoundRect(Context, Png.Padding, Y, Png.RowLabelWidth, RowHeight, 7);
			Context.fillStyle = Row.Color;
			Context.fill();
			Context.font = Png.RowLabelFont;
			Context.fillStyle = Png.TextColor;
			Context.textAlign = "center";
			Context.textBaseline = "middle";
			const LabelLines = WrapWords(Context, Row.Name, () => Png.RowLabelWidth - 12);
			LabelLines.forEach((Line, Index) => Context.fillText(Line, Png.Padding + Png.RowLabelWidth / 2, Y + RowHeight / 2 + (Index - (LabelLines.length - 1) / 2) * 18));

			Boxes.forEach((Box, Index) => {
				const Role = RolesOf(Table)[Index];
				DrawRoundRect(Context, ColumnX[Index] + 0.5, Y + 0.5, Widths[Index] - 1, RowHeight - 1, 7);
				Context.fillStyle = MixHex(Role.Color, Png.BoxBase, PageSizes.BoxTint);
				Context.fill();
				Context.strokeStyle = HexWithAlpha(Role.Color, PageSizes.BoxEdge);
				Context.lineWidth = 1;
				Context.stroke();
				for (const Item of Box.Placed) DrawEntry(Context, Item, Pictures, ColumnX[Index] + Png.BoxPadding + Item.X, Y + Png.BoxPadding + Item.Y);
			});
			Y += RowHeight + Png.GridGap;
		}
		Top += Height + Png.GapBetweenTables;
	}

	return new Promise((Resolve) => {
		try {
			Canvas.toBlob((Blob) => Resolve(Blob ? { Blob, Width: Canvas.width, Height: Canvas.height } : null), "image/png");
		} catch {
			Resolve(null);
		}
	});
}

// The quality picked with the gear next to Download PNG; the first in Layout.Png.Qualities (the best) to start with.
const PngQuality = { Index: 0 };

async function DownloadPng() {
	const Made = await RenderPng(Png.Qualities[PngQuality.Index].Scale);
	if (Made) DownloadBlob(Made.Blob, MakeSafeFileName() + ".png");
	else alert("The browser blocked the PNG. This happens when the page is opened straight from a file; it works once the page is on a website.");
}

document.getElementById("DownloadPngButton").addEventListener("click", DownloadPng);

// ---------- PNG quality picker (the gear) ----------
// Lists each quality with its picture size and the file size it would really be: each is drawn once when the menu
// opens, and kept until the list changes.
const QualityButton = document.getElementById("PngQualityButton");
const QualityMenu = document.getElementById("PngQualityMenu");
const QualitySizes = { ForList: null, Sizes: [] };

function FormatBytes(Bytes) {
	return Bytes >= 1e6 ? `${(Bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(Bytes / 1e3))} KB`;
}

function RenderQualityMenu() {
	QualityMenu.replaceChildren(El("div", "QualityTitle", "PNG quality"));
	Png.Qualities.forEach((Quality, Index) => {
		const Option = El("button", "QualityOption" + (Index === PngQuality.Index ? " Chosen" : ""));
		Option.type = "button";
		const Size = QualitySizes.Sizes[Index];
		Option.append(
			El("span", "QualityName", Quality.Name),
			El("span", "QualitySize", Size ? `${Size.Width}×${Size.Height} px · ${FormatBytes(Size.Bytes)}` : "working out size…"));
		// Picking a quality closes the menu.
		Option.addEventListener("click", () => {
			PngQuality.Index = Index;
			RenderQualityMenu();
			QualityMenu.hidden = true;
		});
		QualityMenu.append(Option);
	});
}

async function OpenQualityMenu() {
	QualityMenu.hidden = false;
	const ListNow = JSON.stringify(TierState);
	if (QualitySizes.ForList !== ListNow) {
		QualitySizes.ForList = ListNow;
		QualitySizes.Sizes = [];
		RenderQualityMenu();
		for (const [Index, Quality] of Png.Qualities.entries()) {
			const Made = await RenderPng(Quality.Scale);
			if (QualitySizes.ForList !== ListNow) return;
			QualitySizes.Sizes[Index] = Made ? { Width: Made.Width, Height: Made.Height, Bytes: Made.Blob.size } : null;
			if (!QualityMenu.hidden) RenderQualityMenu();
		}
	}
	RenderQualityMenu();
}

QualityButton.addEventListener("click", (Event) => {
	Event.stopPropagation();
	if (QualityMenu.hidden) OpenQualityMenu();
	else QualityMenu.hidden = true;
});
QualityMenu.addEventListener("click", (Event) => Event.stopPropagation());
// The menu also closes on a click anywhere else, or on Escape.
document.addEventListener("click", () => { QualityMenu.hidden = true; });
document.addEventListener("keydown", (Event) => { if (Event.key === "Escape") QualityMenu.hidden = true; });

// ---------- Start ----------

ShowTitle();
RenderListFilter();
RenderAll();
