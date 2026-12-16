import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";

const tailwindRgbWithOpacity = /\brgb\((\d+)\s+(\d+)\s+(\d+)\s*\/\s*(var\(--[\w-]+(?:,\s*[\d.]+)?\)|[\d.]+)\)/g;

export default {
  plugins: [
    tailwindcss(),
    {
      postcssPlugin: "homebase-legacy-rgb",
      OnceExit(root) {
        // Tailwind's built-in colors use the newer RGB notation, even when the theme uses commas.
        root.walkDecls(declaration => {
          declaration.value = declaration.value.replace(tailwindRgbWithOpacity, "rgba($1, $2, $3, $4)");
        });
      },
    },
    autoprefixer({ overrideBrowserslist: ["defaults", "iOS >= 10.3", "Safari >= 10.1"] }),
  ],
};
