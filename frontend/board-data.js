export const categories = {
  'standard-form': '標準式與對稱',
  'end-behavior': '大域走向與局部近似',
};

const threadFields = 'id,category,nickname,title,body,created_at';
const replyFields = 'id,thread_id,nickname,body,created_at';
const pageSize = 20;

const examples = [
  {
    id: 'bd0e7183-51ee-41be-b18d-77a0fb604fd9',
    category: 'standard-form', nickname: '教學示例',
    title: '怎麼找出標準式的對稱中心？',
    body: '已知 f(x) = (x−2)³ − 2(x−2) − 1。除了直接讀出中心，還可以用哪兩個點驗證中心對稱？',
    created_at: '2026-12-12T00:00:00Z',
  },
  {
    id: 'b096b78e-135a-4889-ad86-1209aeb559cd',
    category: 'end-behavior', nickname: '教學示例',
    title: '為什麼放大後，曲線看起來像直線？',
    body: '在 x = 2 左右比較曲線與 T(x) = −2(x−2)−1。當你把與中心的距離縮為一半，絕對差距會變成原來的多少？',
    created_at: '2026-12-12T00:00:00Z',
  },
];

const exampleReplies = [
  {
    id: '598c6ae7-b7cc-49c3-a015-fd1a9e703809',
    thread_id: examples[0].id, nickname: '教學示例',
    body: '可以代入 x = 1、3，得到 (1, 0) 和 (3, −2)。兩點的中點是 (2, −1)。',
    created_at: '2026-12-12T00:05:00Z',
  },
];

async function read(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

async function paginate(query, offset) {
  const rows = await read(query.range(offset, offset + pageSize));
  return { rows: rows.slice(0, pageSize), more: rows.length > pageSize };
}

export function boardData(client) {
  if (!client) {
    return {
      async threads(category) {
        return { rows: examples.filter(row => !category || row.category === category), more: false };
      },
      async thread(id) {
        return examples.find(row => row.id === id);
      },
      async replies(id) {
        return { rows: exampleReplies.filter(row => row.thread_id === id), more: false };
      },
    };
  }

  return {
    threads(category, offset) {
      let query = client.from('threads').select(threadFields);
      if (category) query = query.eq('category', category);
      return paginate(query.order('created_at', { ascending: false }).order('id'), offset);
    },
    thread(id) {
      return read(client.from('threads').select(threadFields).eq('id', id).maybeSingle());
    },
    replies(id, offset) {
      return paginate(
        client.from('replies').select(replyFields).eq('thread_id', id).order('created_at').order('id'),
        offset,
      );
    },
    createThread(row) {
      return read(client.from('threads').insert(row).select('id,category').single());
    },
    createReply(id, row) {
      return read(client.from('replies').insert({ ...row, thread_id: id }));
    },
  };
}
