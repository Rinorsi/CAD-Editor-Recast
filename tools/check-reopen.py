"""Check one isolated Vulkan item-page run, using the existing 250 ms slow-page threshold."""

import argparse
import re
import statistics
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("log", type=Path)
    parser.add_argument("--expected", type=int, required=True, help="number of unchanged reopen attempts")
    parser.add_argument("--full-loads", type=int, default=1, help="initial load plus deliberate invalidations")
    parser.add_argument("--profile", help="expected OS:GPU:TYPE:PAGES, e.g. WINDOWS:RTX:DISCRETE:2")
    parser.add_argument("--first-limit-ms", type=float, help="also require a fresh prepared launch and usable item controls within this limit")
    args = parser.parse_args()
    if args.expected < 1 or args.full_loads < 1:
        parser.error("expected and full-loads must be positive")

    frames, extracts, loads = [], [], 0
    profiles = set()
    prepared, initial, controls = [], [], []
    vulkan = False
    for line in args.log.read_text(encoding="utf-8-sig", errors="replace").splitlines():
        if "Using graphics backend Vulkan" in line:
            vulkan = True
        if "CAD Editor renderer:" in line:
            profile = re.search(r"platform=(\w+) vulkan=true gpu=(\w+) type=(\w+) itemPages=(\d+)\b", line)
            if profile:
                profiles.add(":".join(profile.groups()))
        if "Sandbox$BudgetExceeded" in line or "Script stopped: it ran longer than its budget" in line:
            raise SystemExit("Script execution budget exceeded")
        if any(marker in line for marker in ("waiting for VK semaphore", "VulkanCommandEncoder.submit",
                                             "waiting for submit completion", "VK_ERROR_DEVICE_LOST")):
            raise SystemExit("Vulkan submission failed")
        if "[CAD-Editor-Perf]" not in line:
            continue
        if "site=item.prepare " in line:
            prepared.append(line)
        if "site=item.first " in line:
            match = re.search(r"first_extract_us=(\d+) controls_extract_us=(\d+)\b", line)
            if args.first_limit_ms is not None and not match:
                raise SystemExit("Missing first controls measurement")
            if match:
                controls.append(tuple(int(n) / 1000 for n in match.groups()))
        if "page=cadeditor:ui/index.html " in line:
            match = re.search(r"first_frame_callback_ms=(\d+(?:\.\d+)?)\b", line)
            if not match or "status=ready " not in line:
                raise SystemExit(f"Unfinished item page: {line}")
            if "item.reuse=" in line:
                frames.append(float(match[1]))
            else:
                loads += 1
                initial.append((line, float(match[1])))
        elif "site=item.reopen " in line:
            match = re.search(r"first_extract_us=(\d+)\b", line)
            if not match:
                raise SystemExit(f"Invalid extraction measurement: {line}")
            extracts.append(int(match[1]) / 1000)

    if not vulkan:
        raise SystemExit("No Vulkan backend marker")
    if args.profile and profiles != {args.profile.upper()}:
        raise SystemExit(f"Expected {args.profile}, found {sorted(profiles)}")
    if loads != args.full_loads or len(frames) != args.expected or len(extracts) != args.expected:
        raise SystemExit(f"Unexpected counts: full={loads}, callbacks={len(frames)}, extracts={len(extracts)}")
    if args.first_limit_ms is not None:
        if len(prepared) != 1 or len(controls) != loads:
            raise SystemExit(f"Unexpected preparation or controls counts: prepared={len(prepared)}, controls={len(controls)}")
        line, callback = initial[0]
        if "item.prepared=" not in line or "item.facts=" not in line:
            raise SystemExit("First page missed the prepared shell or current item facts")
        first, usable = controls[0]
        print(f"first extraction={first:.3f} ms callback={callback:.3f} ms controls={usable:.3f} ms")
        if not (0 < first <= usable and 0 < callback and max(callback, usable) <= args.first_limit_ms):
            raise SystemExit("First-open timing invalid or over limit")
    for name, values in (("callback", frames), ("extract", extracts)):
        print(f"{name} n={len(values)} median={statistics.median(values):.3f} ms max={max(values):.3f} ms")
    if max(frames + extracts) >= 250:
        raise SystemExit("Reopen took at least 250 ms")
    print("PASS Vulkan item reopen")


if __name__ == "__main__":
    main()
