"""Simple rule-based categorizer fallback for demo purposes."""
def predict(names):
    preds = []
    for n in names:
        s = n.lower()
        if any(w in s for w in ['starbucks', 'mcdonald', 'coffee', 'restaurant', "burger", 'pizza']):
            preds.append('Restaurants')
        elif any(w in s for w in ['grocery', 'walmart', 'whole', 'target']):
            preds.append('Groceries')
        elif any(w in s for w in ['netflix', 'spotify']):
            preds.append('Entertainment')
        elif any(w in s for w in ['shell', 'exxon', 'chevron', 'gas']):
            preds.append('Gas')
        else:
            preds.append('Other')
    return preds
