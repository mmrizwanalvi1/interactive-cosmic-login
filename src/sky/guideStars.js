import { byId } from "../catalog";
import { bodies } from "../scene/bodies";
import { constellations, stars, domePoint } from "./astronomy";

// Include the bright guide stars plus the rest of Orion's Belt and the
// Big Dipper. Use the figure's own keys to resolve shared line endpoints.
const patterns = {
  Ori: ["Mintaka", "Alnilam", "Alnitak", "Saiph"],
  UMa: ["Merak", "Phecda", "Megrez", "Mizar"],
};

export const guideStars = constellations
  .flatMap((figure) =>
    figure.ids
      .map((i) => stars[i])
      .filter(
        (star) =>
          (star.mag <= 2 && figure.keyStars.includes(star)) ||
          patterns[figure.id]?.includes(star.name),
      )
      .map(({ name, point, mag, bv }) => {
        const id = name.toLowerCase();
        const closeUp = byId.get(id);
        return {
          id,
          name: id === "polaris" ? "Polaris (North Star)" : name,
          type: closeUp?.type ?? "Star",
          constellation: figure.name,
          magnitude: mag,
          bv,
          point: domePoint(point),
          description:
            id === "polaris"
              ? "Polaris sits close to the north celestial pole. Its height above the northern horizon roughly matches your latitude in the Northern Hemisphere."
              : closeUp?.description,
          stats: [
            ["Constellation", figure.name],
            ["Apparent magnitude", mag.toFixed(2)],
            ...(closeUp ? [closeUp.stats[0]] : []),
          ],
        };
      }),
  )
  .sort((a, b) => a.magnitude - b.magnitude);

// The renderer and the label buttons must use the same order. Give
// Solar System objects first choice of space, then the brightest stars.
export const skyObjects = [
  ...bodies.map((name) => byId.get(name.toLowerCase())),
  ...guideStars,
];
