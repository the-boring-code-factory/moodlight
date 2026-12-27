This is a demo lesson. It shows the format of a lesson: Markdown, with no `#` title (the page shows the catalogue's), and code blocks in both languages.

## TypeScript

```ts
function greet(name: string): string {
  return `Hello, ${name}!`;
}

console.log(greet('world'));
```

## Rust

```rust
fn greet(name: &str) -> String {
    format!("Hello, {name}!")
}

fn main() {
    println!("{}", greet("world"));
}
```

> **Key takeaway.** The real courses are not in this repository: they live in a private one, cloned beside the code as `academy-content/`. See `docs/academy/content.md`.
