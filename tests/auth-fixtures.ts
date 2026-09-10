// Dados inteiramente simulados; não consultar nem contatar pessoas/números.
export const syntheticCpf = (base = '000000001'): string => {
  let digits = base;
  for (const size of [9, 10]) {
    const sum = [...digits].reduce((total, digit, index) => total + Number(digit) * (size + 1 - index), 0);
    const remainder = sum % 11;
    digits += String(remainder < 2 ? 0 : 11 - remainder);
  }
  return digits;
};
export const registration = {
  fullName: 'Pessoa Simulada', cpf: syntheticCpf(), birthDate: '1990-04-10',
  phone: '(11) 91234-5678', email: 'simulada@example.invalid', password: 'frase simulada de teste 123',
};
