import React from 'react'

export default class DevErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null, info: null }
  }

  componentDidCatch(error, info) {
    // Catch errors in any components below and re-render with error message
    this.setState({ error, info })
    // You could also log error messages to an error reporting service here
    // For dev: surface to console
    console.error('DevErrorBoundary caught error', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 20 }}>
          <h2>Something went wrong (dev)</h2>
          <pre style={{ whiteSpace: 'pre-wrap' }}>{String(this.state.error && this.state.error.toString())}</pre>
          <details style={{ whiteSpace: 'pre-wrap' }}>{this.state.info && this.state.info.componentStack}</details>
        </div>
      )
    }
    return this.props.children
  }
}
