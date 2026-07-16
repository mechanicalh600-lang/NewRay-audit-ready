export interface DocumentItem {
  id: string;
  code: string;
  name: string;
  type: string;
  fileName?: string;
  createdAt: string;
}

const loadDocuments = (): DocumentItem[] => {
  try {
    const saved = localStorage.getItem('documents');
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
};

export const saveDocument = (doc: DocumentItem) => {
  const docs = loadDocuments();
  docs.push(doc);
  localStorage.setItem('documents', JSON.stringify(docs));
};

export const getAllDocuments = () => loadDocuments();

export const deleteDocument = (id: string) => {
  const docs = loadDocuments();
  localStorage.setItem('documents', JSON.stringify(docs.filter((d) => d.id !== id)));
};
