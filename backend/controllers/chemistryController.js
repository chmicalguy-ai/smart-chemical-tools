const chemistryEngine = require('../services/chemistryEngine');

exports.balance = (req, res) => {
  const { equation } = req.body;
  if (!equation) {
    return res.status(400).json({ status: 'invalid', message: 'Equation required' });
  }

  const result = chemistryEngine.balanceEquation(equation);
  res.json(result);
};

exports.analyze = (req, res) => {
  const { compound } = req.body;
  if (!compound) {
    return res.status(400).json({ status: 'invalid', message: 'Compound required' });
  }

  const result = chemistryEngine.analyzeCompound(compound);
  res.json(result);
};
