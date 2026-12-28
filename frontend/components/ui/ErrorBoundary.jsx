import { Component } from 'react';
import { ErrorState } from './ErrorState';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090F1C] flex items-center justify-center p-6">
          <div className="max-w-md w-full">
            <ErrorState
              title="Something went wrong"
              message={this.state.error?.message || 'An unexpected rendering error occurred.'}
              onRetry={this.handleReset}
            />
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
