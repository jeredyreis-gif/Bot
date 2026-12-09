export function evaluateArithmetic(input) {
  let position = 0;
  const text = input.replace(/\s/g, '');
  function primary() {
    if (text[position] === '(') {
      position++;
      const value = expression();
      if (text[position++] !== ')') throw new Error('Parênteses inválidos');
      return value;
    }
    const match = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(text.slice(position));
    if (!match) throw new Error('Número inválido');
    position += match[0].length;
    return Number(match[0]);
  }
  function unary() {
    if (text[position] === '+') { position++; return unary(); }
    if (text[position] === '-') { position++; return -unary(); }
    return primary();
  }
  function term() {
    let value = unary();
    while (['*', '/', '%'].includes(text[position])) {
      const operator = text[position++];
      const right = unary();
      if ((operator === '/' || operator === '%') && right === 0) throw new Error('Divisão por zero');
      value = operator === '*' ? value * right : operator === '/' ? value / right : value % right;
    }
    return value;
  }
  function expression() {
    let value = term();
    while (text[position] === '+' || text[position] === '-') {
      const operator = text[position++];
      const right = term();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  }
  if (!text || text.length > 80 || !/^[\d.+\-*/()%]+$/.test(text)) throw new Error('Expressão inválida');
  const result = expression();
  if (position !== text.length || !Number.isFinite(result)) throw new Error('Expressão inválida');
  return result;
}
