# Mermaid rendering examples

```mermaid
sequenceDiagram
    participant Alice
    participant Bob
    Alice->>Bob: Hello Bob, how are you?
    Bob->>Alice: I am good, thank you!
```

```mermaid
flowchart LR
    A[Start] --> B{Is it?}
    B -->|Yes| C[Do something]
    B -->|No| D[Do something else]
    C --> E[End]
    D --> E[End]
```

```mermaid
classDiagram
    class Animal {
        +str name
        +eat()
    }
    class Dog {
        +String breed
        +bark()
    }
    class Cat {
        +String furColor
        +meow()
    }
    Animal <|-- Dog
    Animal <|-- Cat
```

```mermaid
graph LR;
    A[Apple] -->|Red| B[Banana];
    A -->|Yellow| C[Orange];
```
```mermaid
graph TD
    A[Start] --> B{Decision}
    B -->|Yes| C[OK]
    B -->|No| D[Cancel]
```
