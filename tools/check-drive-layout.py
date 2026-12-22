"""Exercise the shipped layout code without touching Apple accounts or real notes."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess

source = Path('Alcove/CloudLibrary.swift').read_text()
layout = source[source.index('struct DriveLayout'):source.index('extension SyncEngine')]
with TemporaryDirectory() as tmp:
    script = Path(tmp) / 'check.swift'
    script.write_text('import Foundation\n' + layout + r"""
let docs = URL(fileURLWithPath: CommandLine.arguments[1]).appendingPathComponent("Documents")
let fm = FileManager.default
let id = String(repeating: "a", count: 64)
let fresh = try DriveLayout(documents: docs, id: id, pinnedLegacy: nil)
for dir in [fresh.library, fresh.backups, fresh.exports] {
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
}
let folders = try fm.contentsOfDirectory(atPath: docs.path)
precondition(Set(folders) == ["Library", "Backups", "Exports"])
let other = try DriveLayout(documents: docs, id: id, pinnedLegacy: nil)
precondition(other.library == fresh.library && DriveLayout(library: other.library).id == id)
for day in 20000...20008 { try Data().write(to: fresh.snapshotURL(day)) }
try Data().write(to: fresh.backups.appendingPathComponent(".2024-10-14.json.icloud"))
try Data().write(to: fresh.backups.appendingPathComponent("unrelated.json"))
let days = try fresh.snapshotDays()
precondition(days == Array((20000...20010).reversed()).filter { $0 != 20009 })
precondition(fresh.snapshotURL(20000).lastPathComponent == "2024-10-04.json")
let legacyID = String(repeating:"b",count:64)
try Data().write(to: docs.appendingPathComponent("." + legacyID + ".icloud"))
let old = try DriveLayout(documents:docs, id:legacyID, pinnedLegacy:nil)
precondition(old.legacy && old.library.path.hasSuffix(legacyID + "/Alcove"))
precondition(old.snapshotURL(20000).path.hasSuffix("/Snapshots/20000.json"))
precondition((try? DriveLayout(documents:docs, id:legacyID, pinnedLegacy:false)) == nil)
try fm.createDirectory(at:docs.appendingPathComponent(id), withIntermediateDirectories:true)
precondition((try? DriveLayout(documents:docs, id:id, pinnedLegacy:nil)) == nil)
print("Drive layout, discovery, snapshot dates, placeholders and conflicts passed")
""")
    subprocess.run(['xcrun', 'swift', str(script), tmp], check=True)
