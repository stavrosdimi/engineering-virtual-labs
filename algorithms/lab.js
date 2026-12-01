const byId = id => document.getElementById(id);
const ascending = (a, b) => a - b;
const list = values => values.length ? values.join(', ') : 'empty';
const path = values => values.length ? values.join(' → ') : 'none';
const probeCount = visited => `${visited.length} ${visited.length === 1 ? 'probe' : 'probes'}`;

class InputError extends Error {}

function readInteger(value, label, min = -2147483648, max = 2147483647) {
  const token = value.trim();
  const number = Number(token);
  if (!/^[+-]?\d+$/.test(token) || number < min || number > max) {
    throw new InputError(`Enter a whole number from ${min} to ${max} for ${label}.`);
  }
  return number === 0 ? 0 : number;
}

function readList(value, label, required = false) {
  if (!value.trim() && !required) return [];
  const entries = value.split(',');
  if (entries.length > 24) throw new InputError(`Enter at most 24 integers for ${label}.`);
  return entries.map((entry, index) => readInteger(entry, `entry ${index + 1} in ${label}`));
}

function show(output, lines, error = false) {
  output.dataset.error = String(error);
  output.replaceChildren(...lines.map(line => {
    const paragraph = document.createElement('p');
    paragraph.textContent = line;
    return paragraph;
  }));
}

function table(caption, headings, rows) {
  const result = document.createElement('table');
  result.createCaption().textContent = caption;
  const header = result.createTHead().insertRow();
  for (const heading of headings) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = heading;
    header.append(cell);
  }
  const body = result.createTBody();
  for (const [label, ...values] of rows) {
    const row = body.insertRow();
    const key = document.createElement('th');
    key.scope = 'row';
    key.textContent = label;
    row.append(key);
    for (const value of values) row.insertCell().textContent = value;
  }
  return result;
}

function experiment(name, run, detailId) {
  const form = byId(`${name}-form`);
  const output = byId(`${name}-output`);
  const detail = detailId ? byId(detailId) : null;
  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      show(output, run(new FormData(form), detail));
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      detail?.replaceChildren();
      show(output, [error.message], true);
    }
  });
}

experiment('sets', data => {
  const a = new Set(readList(data.get('a'), 'register A'));
  const b = new Set(readList(data.get('b'), 'register B'));
  const sorted = values => list([...values].sort(ascending));
  const onlyA = [...a].filter(id => !b.has(id));
  const onlyB = [...b].filter(id => !a.has(id));
  return [
    `Union: ${sorted(new Set([...a, ...b]))}.`,
    `Intersection: ${sorted([...a].filter(id => b.has(id)))}.`,
    `A minus B: ${sorted(onlyA)}. B minus A: ${sorted(onlyB)}.`,
    `A is a subset of B: ${onlyA.length ? 'no' : 'yes'}.`
  ];
});

const linearForm = byId('linear-form');
const linearOutput = byId('linear-output');
const stack = [];
const queue = [];

function showTickets(message, error = false) {
  show(linearOutput, [
    message,
    `Stack (top first): ${list([...stack].reverse())}.`,
    `Queue (front first): ${list(queue)}.`
  ], error);
}

linearForm.addEventListener('submit', event => {
  event.preventDefault();
  const ticket = byId('ticket').value.trim();
  if (!/^[A-Za-z0-9_-]{1,16}$/.test(ticket)) {
    showTickets('Enter a ticket ID using 1–16 letters, digits, hyphens or underscores.', true);
    return;
  }
  if (stack.length >= 20) {
    showTickets('The structures hold 20 tickets. Remove a ticket before adding another.', true);
    return;
  }
  stack.push(ticket);
  queue.push(ticket);
  showTickets(`Added ${ticket} to both structures.`);
});

byId('take-ticket').addEventListener('click', () => {
  if (!stack.length) {
    showTickets('Both structures are empty.');
    return;
  }
  showTickets(`The stack removed ${stack.pop()}. The queue removed ${queue.shift()}.`);
});

linearForm.addEventListener('reset', () => {
  stack.length = 0;
  queue.length = 0;
  showTickets('Both structures cleared.');
});

function insertionSort(values) {
  const sorted = [...values];
  const passes = [];
  let comparisons = 0;
  for (let i = 1; i < sorted.length; i++) {
    const key = sorted[i];
    let j = i;
    while (j > 0) {
      comparisons++;
      if (sorted[j - 1] <= key) break;
      sorted[j] = sorted[j - 1];
      j--;
    }
    sorted[j] = key;
    passes.push(list(sorted));
  }
  return { sorted, comparisons, passes };
}

function selectionSort(values) {
  const sorted = [...values];
  const passes = [];
  let comparisons = 0;
  for (let i = 0; i < sorted.length - 1; i++) {
    let minimum = i;
    for (let j = i + 1; j < sorted.length; j++) {
      comparisons++;
      if (sorted[j] < sorted[minimum]) minimum = j;
    }
    [sorted[i], sorted[minimum]] = [sorted[minimum], sorted[i]];
    passes.push(list(sorted));
  }
  return { comparisons, passes };
}

function linearSearch(values, target) {
  const visited = [];
  for (const [i, value] of values.entries()) {
    visited.push(i);
    if (value === target) return { index: i, visited };
  }
  return { index: -1, visited };
}

function binarySearch(values, target) {
  let left = 0;
  let right = values.length - 1;
  const visited = [];
  while (left <= right) {
    const middle = Math.floor((left + right) / 2);
    visited.push(middle);
    if (values[middle] === target) return { index: middle, visited };
    if (values[middle] < target) left = middle + 1;
    else right = middle - 1;
  }
  return { index: -1, visited };
}

function searchResult(result) {
  const outcome = result.index === -1 ? 'absent' : `found at index ${result.index}`;
  return `${outcome}, ${probeCount(result.visited)}. Visited indices: ${path(result.visited)}.`;
}

experiment('search', (data, detail) => {
  const values = readList(data.get('values'), 'measured values', true);
  const target = readInteger(data.get('target'), 'the target value');
  const insertion = insertionSort(values);
  const selection = selectionSort(values);
  const rows = [[0, list(values), list(values)]];
  for (const [i, pass] of insertion.passes.entries()) {
    rows.push([i + 1, pass, selection.passes[i]]);
  }
  detail.replaceChildren(table('Array after each pass', ['Pass', 'Insertion sort', 'Selection sort'], rows));
  return [
    `Sorted values: ${list(insertion.sorted)}.`,
    `Sorting comparisons: insertion ${insertion.comparisons}, selection ${selection.comparisons}.`,
    `Linear search (original array, starting at index 0): ${searchResult(linearSearch(values, target))}`,
    `Binary search (sorted array, starting at index 0): ${searchResult(binarySearch(insertion.sorted, target))}`
  ];
}, 'sort-steps');

const height = node => node?.height ?? 0;

function updateHeight(node) {
  node.height = 1 + Math.max(height(node.left), height(node.right));
}

function rotateLeft(root, rotations) {
  const pivot = root.right;
  root.right = pivot.left;
  pivot.left = root;
  updateHeight(root);
  updateHeight(pivot);
  rotations.push(`left at ${root.key}`);
  return pivot;
}

function rotateRight(root, rotations) {
  const pivot = root.left;
  root.left = pivot.right;
  pivot.right = root;
  updateHeight(root);
  updateHeight(pivot);
  rotations.push(`right at ${root.key}`);
  return pivot;
}

function insert(node, key, rotations) {
  if (!node) return { key, height: 1, left: null, right: null };
  if (key < node.key) node.left = insert(node.left, key, rotations);
  else if (key > node.key) node.right = insert(node.right, key, rotations);
  else return node;
  updateHeight(node);
  if (!rotations) return node;

  const balance = height(node.left) - height(node.right);
  if (balance > 1) {
    if (height(node.left.left) < height(node.left.right)) node.left = rotateLeft(node.left, rotations);
    return rotateRight(node, rotations);
  }
  if (balance < -1) {
    if (height(node.right.right) < height(node.right.left)) node.right = rotateRight(node.right, rotations);
    return rotateLeft(node, rotations);
  }
  return node;
}

function treeLookup(root, key) {
  const visited = [];
  let node = root;
  while (node) {
    visited.push(node.key);
    if (node.key === key) return { found: true, visited };
    node = key < node.key ? node.left : node.right;
  }
  return { found: false, visited };
}

function* inorder(node) {
  if (!node) return;
  yield* inorder(node.left);
  yield node;
  yield* inorder(node.right);
}

function hashLookup(slots, key) {
  const capacity = slots.length;
  const start = ((key % capacity) + capacity) % capacity;
  const visited = [];
  for (let offset = 0; offset < capacity; offset++) {
    const index = (start + offset) % capacity;
    visited.push(index);
    if (slots[index] === key) return { found: true, visited, index };
    if (slots[index] === null) return { found: false, visited, index };
  }
  return { found: false, visited, index: -1 };
}

function indexResult(result) {
  return `${result.found ? 'found' : 'absent'}, ${probeCount(result.visited)}. Trace: ${path(result.visited)}.`;
}

experiment('index', (data, detail) => {
  const ids = new Set(readList(data.get('ids'), 'asset IDs'));
  const target = readInteger(data.get('target'), 'the lookup ID');
  const capacity = readInteger(data.get('capacity'), 'the hash table capacity', 2, 31);
  const low = readInteger(data.get('low'), 'the lowest audit ID');
  const high = readInteger(data.get('high'), 'the highest audit ID');
  if (ids.size > capacity) throw new InputError('Provide at least one hash slot for each distinct ID.');
  if (low > high) throw new InputError('The lowest audit ID must be less than or equal to the highest audit ID.');

  let bst = null;
  let avl = null;
  const rotations = [];
  const slots = Array(capacity).fill(null);
  for (const id of ids) {
    bst = insert(bst, id);
    avl = insert(avl, id, rotations);
    slots[hashLookup(slots, id).index] = id;
  }
  const bstNodes = [...inorder(bst)];
  const avlNodes = [...inorder(avl)];
  const treeRows = nodes => nodes.map(node => [node.key, node.left?.key ?? 'none', node.right?.key ?? 'none', node.height]);
  const treeHeadings = ['ID', 'Left child', 'Right child', 'Height'];
  detail.replaceChildren();
  for (const result of [
    table('BST nodes in key order', treeHeadings, treeRows(bstNodes)),
    table('AVL nodes in key order', treeHeadings, treeRows(avlNodes)),
    table('Hash table slots', ['Slot', 'ID'], slots.map((id, index) => [index, id ?? 'empty']))
  ]) {
    const wrapper = document.createElement('div');
    wrapper.className = 'table-wrap';
    wrapper.append(result);
    detail.append(wrapper);
  }
  const audit = avlNodes.map(node => node.key).filter(key => key >= low && key <= high);
  return [
    `BST (root ${bst?.key ?? 'none'}, height ${height(bst)}): ${indexResult(treeLookup(bst, target))}`,
    `AVL (root ${avl?.key ?? 'none'}, height ${height(avl)}): ${indexResult(treeLookup(avl, target))}`,
    `AVL rotations in order: ${list(rotations)}.`,
    `Hash table (${ids.size} of ${capacity} slots occupied): ${indexResult(hashLookup(slots, target))}`,
    `AVL inorder traversal, filtered to the inclusive audit range from ${low} to ${high}: ${list(audit)}.`
  ];
}, 'index-structure');

function network(input) {
  const neighbours = new Map(['A', 'B', 'C', 'D', 'E', 'F'].map(vertex => [vertex, new Set()]));
  if (input.trim()) {
    for (const [i, edge] of input.split(',').entries()) {
      const match = /^([A-F])\s*-\s*([A-F])$/i.exec(edge.trim());
      if (!match) throw new InputError(`Check link ${i + 1}. Use a pair of vertices A to F, such as A-B.`);
      const from = match[1].toUpperCase();
      const to = match[2].toUpperCase();
      if (from === to) throw new InputError(`Link ${i + 1} must join two different vertices.`);
      neighbours.get(from).add(to);
      neighbours.get(to).add(from);
    }
  }
  return new Map([...neighbours].map(([vertex, adjacent]) => [vertex, [...adjacent].sort()]));
}

function breadthFirst(neighbours, start) {
  const parents = new Map([[start, null]]);
  const visits = [start];
  for (const vertex of visits) {
    for (const adjacent of neighbours.get(vertex)) {
      if (parents.has(adjacent)) continue;
      parents.set(adjacent, vertex);
      visits.push(adjacent);
    }
  }
  return { parents, visits };
}

function depthFirst(neighbours, start) {
  const parents = new Map();
  function visit(vertex, parent) {
    parents.set(vertex, parent);
    for (const adjacent of neighbours.get(vertex)) {
      if (!parents.has(adjacent)) visit(adjacent, vertex);
    }
  }
  visit(start, null);
  return { parents, visits: [...parents.keys()] };
}

function graphResult(result, goal, label) {
  const visitOrder = `${label} order: ${path(result.visits)}.`;
  if (!result.parents.has(goal)) return `${visitOrder} Vertex ${goal} is unreachable.`;
  const route = [];
  for (let vertex = goal; vertex !== null; vertex = result.parents.get(vertex)) route.push(vertex);
  const links = route.length - 1;
  const routeName = label === 'BFS' ? 'Fewest-link route' : 'DFS discovery route';
  return `${visitOrder} ${routeName}: ${path(route.reverse())} (${links} ${links === 1 ? 'link' : 'links'}).`;
}

experiment('graph', (data, detail) => {
  const neighbours = network(data.get('edges'));
  const start = data.get('start');
  const goal = data.get('goal');
  detail.replaceChildren(table('Network adjacency list', ['Vertex', 'Neighbours'], [...neighbours].map(
    ([vertex, adjacent]) => [vertex, list(adjacent)]
  )));
  return [
    graphResult(breadthFirst(neighbours, start), goal, 'BFS'),
    graphResult(depthFirst(neighbours, start), goal, 'DFS')
  ];
}, 'graph-adjacency');
