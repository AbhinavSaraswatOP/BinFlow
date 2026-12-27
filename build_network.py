# Build directed shortest paths from the bundled OpenStreetMap road extract.
from pathlib import Path
import osmnx as ox, networkx as nx, json, os
from shapely.geometry import LineString

ROOT = Path(__file__).resolve().parent
locations = [
    ("Municipal depot", 1037, 5800, 0, "Depot"),
    ("4th Phase", 1056, 5742, 86, "Standard"),
    ("Puttenahalli", 1106, 5800, 43, "Standard"),
    ("Yelahanka Junction", 1050, 5918, 92, "Standard"),
    ("Old Town", 1011, 5948, 50, "Standard"),
    ("General Hospital", 993, 5969, 46, "Hospital"),
    ("Sector A", 971, 5862, 35, "Standard"),
    ("New Town School", 982, 5809, 32, "School"),
    ("Sharada Nagar", 949, 5757, 63, "Standard"),
    ("Attur Layout", 994, 5685, 78, "Standard"),
    ("5th Phase", 1084, 5703, 27, "Standard"),
    ("Vegetable Market", 1046, 5771, 56, "Market"),
    ("Allalasandra", 943, 5899, 82, "Standard"),
    ("Gandhi Nagar", 957, 5965, 60, "Standard"),
    ("Venkatala", 1092, 6004, 39, "Standard"),
    ("Sector B", 1004, 5760, 23, "Standard"),
]


def build():
    g = ox.graph_from_xml(ROOT / "roads.osm", simplify=False, retain_all=True)
    g = g.subgraph(max(nx.strongly_connected_components(g), key=len)).copy()

    coords = lambda i: [round(g.nodes[i]["y"], 6), round(g.nodes[i]["x"], 6)]
    ids = []
    bins = []
    for i, (name, lat, lng, fill, kind) in enumerate(locations):
        node = min(
            g,
            key=lambda n: (g.nodes[n]["y"] - 13 - lat / 1e4) ** 2
            + (g.nodes[n]["x"] - 77 - lng / 1e4) ** 2,
        )
        ids.append(node)

        bins.append(
            dict(
                id=i, name=name, coord=coords(node), kind=kind, initial=fill, volume=120
            )
        )
    matrix = []
    paths = []
    for n in ids:
        d, p = nx.single_source_dijkstra(g, n, weight="length")
        matrix.append([round(d[j]) for j in ids])
        paths.append(
            [
                (
                    []
                    if j == n
                    else [
                        [round(y, 6), round(x, 6)]
                        for y, x in LineString([coords(k) for k in p[j]])
                        .simplify(0.000015)
                        .coords
                    ]
                )
                for j in ids
            ]
        )
    data = dict(
        bins=bins, dist=matrix, paths=paths, bounds=[[13.091, 77.565], [13.115, 77.605]]
    )
    data["nodeCount"] = len(g)
    data["edgeCount"] = g.number_of_edges()
    return data


if __name__ == "__main__":
    info = build()
    print(info["nodeCount"], "nodes and", info["edgeCount"], "edges.")
    print(len(info["dist"]), "distance matrix rows.")
