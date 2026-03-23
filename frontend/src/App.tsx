import { useState } from 'react';
import UploadPage from './pages/UploadPage';
import ResultsPage from './pages/ResultsPage';
import DashboardPage from './pages/DashboardPage';
import type { Transaction, CategorizedTransaction } from './lib/categorizer';
import { categorize } from './lib/categorizer';

function App() {
  const [transactions, setTransactions] = useState<CategorizedTransaction[]>([]);
  const [currentStep, setCurrentStep] = useState<'upload' | 'results' | 'dashboard'>('upload');

  const handleTransactionsLoaded = async (rawTransactions: Transaction[]) => {
    try {
      const categorized = await categorize(rawTransactions);
      setTransactions(categorized);
    } catch (err) {
      console.error('Categorization failed:', err);
      alert(err instanceof Error ? err.message : 'Categorization failed');
      setCurrentStep('upload'); // stay on upload page
    }
  };

  const handleUpdateTransaction = (index: number, updates: Partial<CategorizedTransaction>) => {
    const updated = [...transactions];
    updated[index] = { ...updated[index], ...updates };
    setTransactions(updated);
  };

  const renderCurrentPage = () => {
    switch (currentStep) {
      case 'upload':
        return (
          <UploadPage
            onTransactionsLoaded={handleTransactionsLoaded}
            onNext={() => setCurrentStep('results')}
          />
        );
      case 'results':
        return (
          <ResultsPage
            transactions={transactions}
            onBack={() => setCurrentStep('upload')}
            onNext={() => setCurrentStep('dashboard')}
            onUpdateTransaction={handleUpdateTransaction}
          />
        );
      case 'dashboard':
        return (
          <DashboardPage
            transactions={transactions}
            onBack={() => setCurrentStep('results')}
            onUpdateTransaction={handleUpdateTransaction}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="App">
      {renderCurrentPage()}
    </div>
  );
}

export default App;
