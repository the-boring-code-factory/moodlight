Ceci est une leçon de démonstration. Elle montre le format d'une leçon : du Markdown, sans titre `#` (la page affiche celui du catalogue), avec des blocs de code dans les deux langages.

## TypeScript

```ts
function greet(name: string): string {
  return `Bonjour, ${name} !`;
}

console.log(greet('monde'));
```

## Rust

```rust
fn greet(name: &str) -> String {
    format!("Bonjour, {name} !")
}

fn main() {
    println!("{}", greet("monde"));
}
```

> **À retenir.** Les vrais cours ne sont pas dans ce dépôt : ils vivent dans un dépôt privé, cloné à côté du code dans `academy-content/`. Voir `docs/academy/content.md`.
