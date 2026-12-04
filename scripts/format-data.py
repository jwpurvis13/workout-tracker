"""Pretty-print program data with leaf objects/arrays kept on one line."""
import json, sys

def dump(v, ind=0):
    pad = "  " * ind
    if isinstance(v, (dict, list)) and not any(isinstance(x, (dict, list)) for x in (v.values() if isinstance(v, dict) else v)):
        return json.dumps(v, ensure_ascii=False, separators=(", ", ": "))
    if isinstance(v, dict):
        items = [f'{pad}  {json.dumps(k)}: {dump(x, ind + 1)}' for k, x in v.items()]
        return "{\n" + ",\n".join(items) + f"\n{pad}}}"
    if isinstance(v, list):
        if all(isinstance(x, dict) and not any(isinstance(y, (dict, list)) for y in x.values()) for x in v) and len(v) <= 4:
            return "[" + ", ".join(dump(x) for x in v) + "]"
        return "[\n" + ",\n".join(f"{pad}  {dump(x, ind + 1)}" for x in v) + f"\n{pad}]"
    return json.dumps(v, ensure_ascii=False)

for path in sys.argv[1:]:
    data = json.load(open(path))
    open(path, "w").write(dump(data) + "\n")
