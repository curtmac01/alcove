"""Create a disposable Apple distribution project without editing the checkout."""
import argparse
import plistlib
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEAM = "NH75LP9N7T"
APP = "com.curtmac.alcove.phone"


def replace(text, pattern, value="", count=1):
    result, found = re.subn(pattern, lambda _: value, text, flags=re.M)
    if found != count:
        raise ValueError(f"Unexpected source layout for {pattern}: {found} matches")
    return result


def stage(out):
    if ROOT == out or ROOT in out.parents:
        raise ValueError("Choose a new directory outside the checkout")
    out.mkdir()
    for name in ("Alcove", "AlcovePhone"):
        mac = name == "Alcove"
        project = name + ".xcodeproj"
        for folder in (project, name):
            shutil.copytree(ROOT / folder, out / folder,
                            ignore=shutil.ignore_patterns("xcuserdata", "Package.resolved", ".DS_Store"))
        pbx = out / project / "project.pbxproj"
        text = replace(pbx.read_text(), 'DEVELOPMENT_TEAM = "";', f'DEVELOPMENT_TEAM = {TEAM};', 2)
        text = replace(text, r'MARKETING_VERSION = [0-9.]+;', 'MARKETING_VERSION = 1.0;', 2)
        if mac:
            text = replace(text, r'CODE_SIGN_IDENTITY = "-";', count=2)
            text = replace(text, r'PRODUCT_BUNDLE_IDENTIFIER = com\.curtmac\.alcove;',
                           f'PRODUCT_BUNDLE_IDENTIFIER = {APP};', 2)
            # Remove the sole package, its product and the framework build-file edge.
            for section in ("XCRemoteSwiftPackageReference", "XCSwiftPackageProductDependency"):
                text = replace(text, rf'/\* Begin {section} section \*/[\s\S]*?/\* End {section} section \*/')
            text = replace(text, r'^\t\t[A-F0-9]+ = \{\n\s*isa = PBXBuildFile;\n\s*productRef = [A-F0-9]+;\n\s*\};')
            for ident in ("D4C3F5B7A9EBD3F5A7B9CBE3", "E5B4A6C8BAFCE4A6C8BADCF4", "F6A5B7D9CB0DF5B7D9CBED05"):
                text = replace(text, rf'^\s*{ident},$')
            if re.search('sparkle|packageProductDependencies = \\(\\s*\\w', text, re.I):
                raise ValueError("Review Mac package dependencies")
        if text.count(f"PRODUCT_BUNDLE_IDENTIFIER = {APP};") != 2:
            raise ValueError("Store identifier mismatch")
        if not mac:
            text = replace(text, 'DEVELOPMENT_TEAM = ' + TEAM + ';',
                           'DEVELOPMENT_TEAM = ' + TEAM + ';\n\t\t\t\tCODE_SIGN_ENTITLEMENTS = AlcovePhone/Cloud.entitlements;', 2)
        text = replace(text, "DEVELOPMENT_TEAM = " + TEAM + ";",
                       "DEVELOPMENT_TEAM = " + TEAM + ';\n\t\t\t\tOTHER_SWIFT_FLAGS = "$(inherited) -D ALCOVE_CLOUD";', 2)
        pbx.write_text(text)

        folder = out / name
        controller = folder / "WebController.swift"
        swift = controller.read_text()
        swift = replace(swift, r'    let updater: Updater[\s\S]*?(?=    let sync: SyncEngine)', '')
        swift = replace(swift, r'    // MARK: Updates[\s\S]*?reply\(nil, "Unknown update call"\)\s*\}\s*\}', '')
        swift = replace(swift, r'        updater = Updater\(bundled: webFolder\)\s*files = BundleSchemeHandler\(root: updater.prepareAtLaunch\(\)\)',
                        '        files = BundleSchemeHandler(root: webFolder)')
        swift = swift.replace('"folioUpdate", ', '')
        swift = re.sub(r'^.*(?:folioUpdate|private var updateTimer:|verified update \(see Updater).*\n', '', swift, flags=re.M)
        if re.search('updater|appUpdates|updateTimer|folioUpdate', swift, re.I):
            raise ValueError("Unexpected update integration")
        controller.write_text(swift)
        entry = folder / ("AppDelegate.swift" if mac else "App.swift")
        swift = replace(entry.read_text(), r'^ +web\.startUpdateChecks\(\)\n')
        # Shows the app's iCloud folder in iCloud Drive, named Alcove.
        plist = folder / "Info.plist"
        listed = plistlib.loads(plist.read_bytes())
        listed["NSUbiquitousContainers"] = {"iCloud." + APP: {
            "NSUbiquitousContainerIsDocumentScopePublic": True,
            "NSUbiquitousContainerName": "Alcove",
            "NSUbiquitousContainerSupportedFolderLevels": "Any",
        }}
        # Export compliance, as answered in App Store Connect: standard algorithms (libsodium), not distributed in France,
        # so no documentation is required and the encryption counts as exempt for this key.
        listed["ITSAppUsesNonExemptEncryption"] = False
        plist.write_bytes(plistlib.dumps(listed))
        if mac:
            swift = replace(swift, r'    @objc private func checkForUpdates[\s\S]*?(?=    @objc private func showAbout)')
            swift = replace(swift, r'^ +checkUpdates\(\),\n +\.separator\(\),\n')
            swift = replace(swift, r'^ +(?:private lazy var appUpdates = AppUpdates\(\)|web\.appUpdates = appUpdates)\n', count=2)
            (folder / "AppUpdates.swift").write_text("// Updates are distributed by Apple.\n")
            (folder / "Updater.swift").write_text("// Serve only bundled assets.\n")
            info = folder / "Info.plist"
            metadata = plistlib.loads(info.read_bytes())
            metadata = {k:v for k,v in metadata.items() if not k.startswith("SU")}
            metadata["LSApplicationCategoryType"] = "public.app-category.productivity"
            info.write_bytes(plistlib.dumps(metadata))
            entitlement = folder / "Alcove.entitlements"
            ent = plistlib.loads(entitlement.read_bytes())
            del ent["com.apple.security.cs.disable-library-validation"]
            del ent["com.apple.security.temporary-exception.mach-lookup.global-name"]
            if not ent["com.apple.security.app-sandbox"]:
                raise ValueError("Mac sandbox required")
            entitlement.write_bytes(plistlib.dumps(ent))
        entry.write_text(swift)
        container = "iCloud." + APP
        entitlement = folder / ("Alcove.entitlements" if mac else "Cloud.entitlements")
        ent = plistlib.loads(entitlement.read_bytes()) if mac else {}
        ent.update({
            "com.apple.developer.icloud-container-identifiers": [container],
            "com.apple.developer.ubiquity-container-identifiers": [container],
            "com.apple.developer.icloud-services": ["CloudDocuments"],
        })
        entitlement.write_bytes(plistlib.dumps(ent))
        engine = folder / "SyncEngine.swift"
        engine.write_text(engine.read_text() + "\n" + (ROOT / "Alcove/CloudLibrary.swift").read_text())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    stage(parser.parse_args().destination.resolve())
